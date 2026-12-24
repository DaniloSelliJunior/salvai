import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { nameFields } from "../domain/name-key";
import type { AssessmentInput, AssessmentKind, HolidayInput, SlotInput } from "../domain/schemas";
import { planSlotChange, type SlotChange, type SlotChangeRefusal } from "../domain/replace-slot";
import { findSlotConflict } from "../domain/slot-conflict";
import type { AgendaEntry } from "../domain/week-agenda";
import { syncTermLessonsIn, type Tx } from "./lessons";
import {
  countMarkedLessonsLostByHoliday,
  countMarkedLessonsLostBySlotChange,
  countMarkedLessonsOfSlot,
  type LostMarksOption,
  requireNoLostMarks,
} from "./lost-marks";
import type { Db } from "./open";
import { assessments, events, lessons, scheduleSlots, terms } from "./schema";
import { isUniqueViolation } from "./terms";

// Manual entry for the calendar (stage 2, step 4): schedule slots, holidays
// and assessments. Every write that changes which lessons exist recalculates
// them with syncTermLessonsIn() in the same transaction, so the lessons
// never disagree with the slots and holidays.
//
// A write that would remove lessons with an attendance mark throws
// MarksWouldBeLostError, and changes nothing, unless the student confirmed
// (db/lost-marks.ts).
//
// Callers check ownership first (the course or term belongs to the user) and
// pass it here; every query below is also limited to that course or term.

type CourseRef = { id: string; termId: string };

export type ScheduleSlot = typeof scheduleSlots.$inferSelect;
export type SlotWithLessons = ScheduleSlot & { lessonCount: number };

// ---- Schedule slots ----

export function listCourseSlots(db: Db, courseId: string): SlotWithLessons[] {
  return db
    .select({ slot: scheduleSlots, lessonCount: count(lessons.id) })
    .from(scheduleSlots)
    .leftJoin(lessons, eq(lessons.slotId, scheduleSlots.id))
    .where(eq(scheduleSlots.courseId, courseId))
    .groupBy(scheduleSlots.id)
    .orderBy(
      asc(scheduleSlots.weekday),
      asc(scheduleSlots.startTime),
      // Empty validity (from the term start) first.
      sql`${scheduleSlots.validFrom} IS NOT NULL`,
      asc(scheduleSlots.validFrom),
    )
    .all()
    .map((row) => ({ ...row.slot, lessonCount: row.lessonCount }));
}

// Every slot of the term, for the Calendar: its time rows and the lessons a
// holiday took away (domain/calendar-views.ts).
export function listTermSlots(db: Db, termId: string): ScheduleSlot[] {
  return db.select().from(scheduleSlots).where(eq(scheduleSlots.termId, termId)).all();
}

export type SlotResult =
  | { ok: true; value: ScheduleSlot }
  | { ok: false; reason: "conflict"; conflict: ScheduleSlot }
  | { ok: false; reason: "not_found" };

// The first other slot of the course that conflicts with `input`
// (domain/slot-conflict.ts). `exceptId` leaves out the slot being edited.
function slotConflict(tx: Tx, course: CourseRef, input: SlotInput, exceptId?: string) {
  const term = tx.select().from(terms).where(eq(terms.id, course.termId)).get();
  if (!term) throw new Error(`Semestre não encontrado: ${course.termId}`);
  const others = tx
    .select()
    .from(scheduleSlots)
    .where(and(eq(scheduleSlots.courseId, course.id), exceptId ? ne(scheduleSlots.id, exceptId) : undefined))
    .all();
  return findSlotConflict({ courseId: course.id, ...input }, others, term);
}

// Inserts a slot inside an open transaction, without the conflict check or
// the lessons: the caller does both (createScheduleSlot below, and the AI
// review confirmation, which checks every slot first and syncs once).
export function insertSlotIn(tx: Tx, course: CourseRef, input: SlotInput, sourceMaterialId: string | null = null) {
  return tx
    .insert(scheduleSlots)
    .values({ termId: course.termId, courseId: course.id, ...input, sourceMaterialId })
    .returning()
    .get();
}

// Refuses a slot that conflicts with another of the same course and names
// the one it conflicts with.
export function createScheduleSlot(db: Db, course: CourseRef, input: SlotInput): SlotResult {
  return db.transaction(
    (tx): SlotResult => {
      const conflict = slotConflict(tx, course, input);
      if (conflict) return { ok: false, reason: "conflict", conflict };

      const slot = insertSlotIn(tx, course, input);
      syncTermLessonsIn(tx, course.termId);
      return { ok: true, value: slot };
    },
    { behavior: "immediate" },
  );
}

// Same conflict check as on creation, against the other slots. The lessons
// are recalculated in the same transaction: a new weekday or validity moves
// them; a new time or place keeps them (both come from the slot).
export function updateScheduleSlot(
  db: Db,
  course: CourseRef,
  slotId: string,
  input: SlotInput,
  options: LostMarksOption = {},
): SlotResult {
  return db.transaction(
    (tx): SlotResult => {
      const exists = tx
        .select({ id: scheduleSlots.id })
        .from(scheduleSlots)
        .where(and(eq(scheduleSlots.id, slotId), eq(scheduleSlots.courseId, course.id)))
        .get();
      if (!exists) return { ok: false, reason: "not_found" };
      const conflict = slotConflict(tx, course, input, slotId);
      if (conflict) return { ok: false, reason: "conflict", conflict };

      requireNoLostMarks(countMarkedLessonsLostBySlotChange(tx, course.termId, slotId, input), options);
      const slot = tx.update(scheduleSlots).set(input).where(eq(scheduleSlots.id, slotId)).returning().get();
      syncTermLessonsIn(tx, course.termId);
      return { ok: true, value: slot };
    },
    { behavior: "immediate" },
  );
}

export type ReplaceSlotResult =
  | { ok: true; value: { previous: ScheduleSlot; next: ScheduleSlot } }
  | { ok: false; reason: "not_found" }
  | SlotChangeRefusal;

// Changes the class from a date on (domain/replace-slot.ts): shortens the old
// slot to the day before and creates the new one, then recalculates the
// lessons. Those until the day before belong to the old slot and keep their
// ids; its later ones go and the new slot's come in. The new slot has no
// source file: the old file does not show it. All in one transaction: any
// failure leaves the old slot as it was.
export function replaceSlotFrom(
  db: Db,
  course: CourseRef,
  slotId: string,
  change: SlotChange,
  options: LostMarksOption = {},
): ReplaceSlotResult {
  return db.transaction(
    (tx): ReplaceSlotResult => {
      const term = tx.select().from(terms).where(eq(terms.id, course.termId)).get();
      const slots = tx.select().from(scheduleSlots).where(eq(scheduleSlots.courseId, course.id)).all();
      const slot = slots.find((candidate) => candidate.id === slotId);
      if (!term || !slot) return { ok: false, reason: "not_found" };

      const others = slots.filter((candidate) => candidate.id !== slotId);
      const plan = planSlotChange(slot, change, others, term);
      if (!plan.ok) return plan;
      const shortened = { validUntil: plan.oldValidUntil };
      requireNoLostMarks(countMarkedLessonsLostBySlotChange(tx, course.termId, slotId, shortened), options);

      const previous = tx
        .update(scheduleSlots)
        .set(shortened)
        .where(eq(scheduleSlots.id, slotId))
        .returning()
        .get();
      const next = insertSlotIn(tx, course, plan.next);
      syncTermLessonsIn(tx, course.termId);
      return { ok: true, value: { previous, next } };
    },
    { behavior: "immediate" },
  );
}

// Removes the slot and, first, its lessons (docs/especificacao.md, section 8). From
// stage 4 on, a lesson with material blocks this with a clear error.
export function deleteScheduleSlot(
  db: Db,
  course: CourseRef,
  slotId: string,
  options: LostMarksOption = {},
): boolean {
  return db.transaction(
    (tx) => {
      const slot = tx
        .select({ id: scheduleSlots.id })
        .from(scheduleSlots)
        .where(and(eq(scheduleSlots.id, slotId), eq(scheduleSlots.courseId, course.id)))
        .get();
      if (!slot) return false;
      requireNoLostMarks(countMarkedLessonsOfSlot(tx, slot.id), options);
      tx.delete(lessons).where(eq(lessons.slotId, slot.id)).run();
      tx.delete(scheduleSlots).where(eq(scheduleSlots.id, slot.id)).run();
      return true;
    },
    { behavior: "immediate" },
  );
}

// ---- Holidays ----

export type Holiday = typeof events.$inferSelect;

export function listTermHolidays(db: Db, termId: string): Holiday[] {
  return db
    .select()
    .from(events)
    .where(and(eq(events.termId, termId), eq(events.kind, "holiday")))
    .orderBy(asc(events.date), asc(events.title))
    .all();
}

// A holiday removes the lessons of that day, in every course of the term.
export function createHoliday(db: Db, termId: string, input: HolidayInput, options: LostMarksOption = {}): Holiday {
  return db.transaction(
    (tx) => {
      requireNoLostMarks(countMarkedLessonsLostByHoliday(tx, termId, [input.date]), options);
      const holiday = tx
        .insert(events)
        .values({ termId, kind: "holiday", title: input.title, date: input.date })
        .returning()
        .get();
      syncTermLessonsIn(tx, termId);
      return holiday;
    },
    { behavior: "immediate" },
  );
}

// Several holidays at once (the national ones the student confirmed). A
// date that already has a holiday is skipped, whatever its name. One
// transaction: the holidays and the recalculated lessons commit together.
export function addHolidays(
  db: Db,
  termId: string,
  holidays: HolidayInput[],
  options: LostMarksOption = {},
): { added: number; skipped: number } {
  return db.transaction(
    (tx) => {
      const dates = holidays.map((holiday) => holiday.date);
      requireNoLostMarks(countMarkedLessonsLostByHoliday(tx, termId, dates), options);
      const taken = new Set(
        tx
          .select({ date: events.date })
          .from(events)
          .where(and(eq(events.termId, termId), eq(events.kind, "holiday")))
          .all()
          .map((event) => event.date),
      );
      let added = 0;
      for (const holiday of holidays) {
        if (taken.has(holiday.date)) continue;
        tx.insert(events).values({ termId, kind: "holiday", title: holiday.title, date: holiday.date }).run();
        taken.add(holiday.date);
        added++;
      }
      if (added > 0) syncTermLessonsIn(tx, termId);
      return { added, skipped: holidays.length - added };
    },
    { behavior: "immediate" },
  );
}

// A new date brings back the lessons of the old day and removes the new one's.
export function updateHoliday(
  db: Db,
  termId: string,
  holidayId: string,
  input: HolidayInput,
  options: LostMarksOption = {},
): boolean {
  return db.transaction(
    (tx) => {
      const updated = tx
        .update(events)
        .set({ title: input.title, date: input.date })
        .where(and(eq(events.id, holidayId), eq(events.termId, termId), eq(events.kind, "holiday")))
        .returning({ id: events.id })
        .get();
      if (!updated) return false;
      // The update above is undone if this throws.
      requireNoLostMarks(countMarkedLessonsLostByHoliday(tx, termId, [input.date], holidayId), options);
      syncTermLessonsIn(tx, termId);
      return true;
    },
    { behavior: "immediate" },
  );
}

// The lessons of that day come back, unless another holiday is on the same date.
export function deleteHoliday(db: Db, termId: string, holidayId: string): boolean {
  return db.transaction(
    (tx) => {
      const removed = tx
        .delete(events)
        .where(and(eq(events.id, holidayId), eq(events.termId, termId), eq(events.kind, "holiday")))
        .returning({ id: events.id })
        .get();
      if (!removed) return false;
      syncTermLessonsIn(tx, termId);
      return true;
    },
    { behavior: "immediate" },
  );
}

// ---- Assessments ----

export type AssessmentRow = {
  id: string;
  name: string;
  kind: AssessmentKind;
  weight: number | null;
  eventId: string | null;
  date: string | null;
  hasGrade: boolean;
  role: "regular" | "substitute" | "complementary";
};

// Dated ones first, by date; then the ones without a date, by name.
export function listCourseAssessments(db: Pick<Db, "select">, courseId: string): AssessmentRow[] {
  return db
    .select({
      id: assessments.id,
      name: assessments.name,
      kind: assessments.kind,
      weight: assessments.weight,
      eventId: assessments.eventId,
      date: events.date,
      grade: assessments.grade,
      role: assessments.role,
    })
    .from(assessments)
    .leftJoin(events, eq(events.id, assessments.eventId))
    .where(eq(assessments.courseId, courseId))
    .orderBy(sql`${events.date} IS NULL`, asc(events.date), asc(assessments.nameKey))
    .all()
    .map(({ grade, ...row }) => ({ ...row, hasGrade: grade !== null }));
}

export type AssessmentResult =
  | { ok: true; value: typeof assessments.$inferSelect }
  | { ok: false; reason: "duplicate_name" | "not_found" };

// A name already used in the course becomes "duplicate_name"; anything else
// is a real error.
function catchDuplicate(write: () => AssessmentResult): AssessmentResult {
  try {
    return write();
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate_name" };
    throw error;
  }
}

// The file and page an assessment was read from (AI review); empty when
// typed by hand.
export type AssessmentSource = { materialId: string; page: number | null };

// With a date, the assessment gets its exam or assignment event (same name
// and kind) on the calendar; without one, it has no event until a date is
// known, but keeps its kind. Inside an open transaction: used by
// createAssessment() and by the AI review confirmation.
export function insertAssessmentIn(tx: Tx, course: CourseRef, input: AssessmentInput, source?: AssessmentSource) {
  const origin = {
    sourceMaterialId: source?.materialId ?? null,
    sourcePage: source?.page ?? null,
  };
  const event = input.date
    ? tx
        .insert(events)
        .values({ termId: course.termId, courseId: course.id, kind: input.kind, title: input.name, date: input.date, ...origin })
        .returning()
        .get()
    : undefined;
  return tx
    .insert(assessments)
    .values({
      termId: course.termId,
      courseId: course.id,
      ...nameFields(input.name),
      kind: input.kind,
      weight: input.weight,
      eventId: event?.id ?? null,
      ...origin,
    })
    .returning()
    .get();
}

export function createAssessment(db: Db, course: CourseRef, input: AssessmentInput): AssessmentResult {
  return catchDuplicate(() =>
    db.transaction((tx) => ({ ok: true as const, value: insertAssessmentIn(tx, course, input) }), {
      behavior: "immediate",
    }),
  );
}

// Keeps the event in step with the assessment: created when a date appears,
// updated (title, kind, date) while there is one, removed when the date is
// cleared. The key (event_id, course_id, kind) is checked after every
// statement, so a change of kind or a removal first unlinks the event.
// `source` is given only when the date came from a file (the AI review):
// then the assessment and the event say so; otherwise the source stays as it
// was. In a transaction already open: used by updateAssessment() and by the
// AI review confirmation.
export function updateAssessmentIn(
  tx: Tx,
  course: CourseRef,
  assessmentId: string,
  input: AssessmentInput,
  source?: AssessmentSource,
): AssessmentResult {
  const current = tx
    .select()
    .from(assessments)
    .where(and(eq(assessments.id, assessmentId), eq(assessments.courseId, course.id)))
    .get();
  if (!current) return { ok: false, reason: "not_found" };
  const origin = source ? { sourceMaterialId: source.materialId, sourcePage: source.page } : {};

  let eventId = current.eventId;
  if (eventId && (!input.date || input.kind !== current.kind)) {
    tx.update(assessments).set({ eventId: null }).where(eq(assessments.id, assessmentId)).run();
  }
  if (eventId && !input.date) {
    tx.delete(events).where(eq(events.id, eventId)).run();
    eventId = null;
  } else if (eventId && input.date) {
    tx.update(events)
      .set({ kind: input.kind, title: input.name, date: input.date, ...origin })
      .where(eq(events.id, eventId))
      .run();
  } else if (input.date) {
    eventId = tx
      .insert(events)
      .values({ termId: course.termId, courseId: course.id, kind: input.kind, title: input.name, date: input.date, ...origin })
      .returning({ id: events.id })
      .get().id;
  }

  const assessment = tx
    .update(assessments)
    .set({ ...nameFields(input.name), kind: input.kind, weight: input.weight, eventId, ...origin })
    .where(eq(assessments.id, assessmentId))
    .returning()
    .get();
  return { ok: true, value: assessment };
}

export function updateAssessment(
  db: Db,
  course: CourseRef,
  assessmentId: string,
  input: AssessmentInput,
): AssessmentResult {
  return catchDuplicate(() =>
    db.transaction((tx) => updateAssessmentIn(tx, course, assessmentId, input), { behavior: "immediate" }),
  );
}

// Removes the assessment and then its event (the event is referenced by it).
export function deleteAssessment(db: Db, course: CourseRef, assessmentId: string): boolean {
  return db.transaction(
    (tx) => {
      const removed = tx
        .delete(assessments)
        .where(and(eq(assessments.id, assessmentId), eq(assessments.courseId, course.id)))
        .returning({ eventId: assessments.eventId })
        .get();
      if (!removed) return false;
      if (removed.eventId) tx.delete(events).where(eq(events.id, removed.eventId)).run();
      return true;
    },
    { behavior: "immediate" },
  );
}

// ---- Agenda (the weekly list of stage 2, step 5) ----

// Everything dated in the term: lessons (time and place from their slot),
// holidays and the other events (with the weight of their assessment, if
// any). Grouping by week is pure: domain/week-agenda.ts.
export function listTermAgenda(db: Db, termId: string): AgendaEntry[] {
  const lessonRows = db
    .select({
      id: lessons.id,
      date: lessons.date,
      courseId: lessons.courseId,
      startTime: scheduleSlots.startTime,
      endTime: scheduleSlots.endTime,
      location: scheduleSlots.location,
    })
    .from(lessons)
    .innerJoin(scheduleSlots, eq(scheduleSlots.id, lessons.slotId))
    .where(eq(scheduleSlots.termId, termId))
    .all();

  const eventRows = db
    .select({
      id: events.id,
      date: events.date,
      kind: events.kind,
      title: events.title,
      courseId: events.courseId,
      weight: assessments.weight,
    })
    .from(events)
    .leftJoin(assessments, eq(assessments.eventId, events.id))
    .where(eq(events.termId, termId))
    .all();

  return [
    ...lessonRows.map((row) => ({ type: "lesson" as const, ...row })),
    ...eventRows.map((row): AgendaEntry =>
      row.kind === "holiday"
        ? { type: "holiday", id: row.id, date: row.date, title: row.title }
        : { type: "event", ...row, kind: row.kind },
    ),
  ];
}

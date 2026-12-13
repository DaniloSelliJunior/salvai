import { and, asc, count, eq, sql } from "drizzle-orm";
import { nameFields } from "../domain/name-key";
import type { AssessmentInput, HolidayInput, SlotInput } from "../domain/schemas";
import { findSlotConflict } from "../domain/slot-conflict";
import { syncTermLessonsIn } from "./lessons";
import type { Db } from "./open";
import { assessments, events, lessons, scheduleSlots, terms } from "./schema";
import { isUniqueViolation } from "./terms";

// Manual entry for the calendar (stage 2, step 4): schedule slots, holidays
// and assessments. Every write that changes which lessons exist recalculates
// them with syncTermLessonsIn() in the same transaction, so the lessons
// never disagree with the slots and holidays.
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

export type CreateSlotResult = { ok: true; value: ScheduleSlot } | { ok: false; conflict: ScheduleSlot };

// Refuses a slot that conflicts with another of the same course
// (domain/slot-conflict.ts) and names the one it conflicts with.
export function createScheduleSlot(db: Db, course: CourseRef, input: SlotInput): CreateSlotResult {
  return db.transaction(
    (tx): CreateSlotResult => {
      const term = tx.select().from(terms).where(eq(terms.id, course.termId)).get();
      if (!term) throw new Error(`Semestre não encontrado: ${course.termId}`);
      const existing = tx.select().from(scheduleSlots).where(eq(scheduleSlots.courseId, course.id)).all();
      const conflict = findSlotConflict({ courseId: course.id, ...input }, existing, term);
      if (conflict) return { ok: false, conflict };

      const slot = tx
        .insert(scheduleSlots)
        .values({ termId: course.termId, courseId: course.id, ...input })
        .returning()
        .get();
      syncTermLessonsIn(tx, course.termId);
      return { ok: true, value: slot };
    },
    { behavior: "immediate" },
  );
}

// Removes the slot and, first, its lessons (AGENTS.md, section 8). From
// stage 4 on, a lesson with material blocks this with a clear error.
export function deleteScheduleSlot(db: Db, course: CourseRef, slotId: string): boolean {
  return db.transaction(
    (tx) => {
      const slot = tx
        .select({ id: scheduleSlots.id })
        .from(scheduleSlots)
        .where(and(eq(scheduleSlots.id, slotId), eq(scheduleSlots.courseId, course.id)))
        .get();
      if (!slot) return false;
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
export function createHoliday(db: Db, termId: string, input: HolidayInput): Holiday {
  return db.transaction(
    (tx) => {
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
  weight: number | null;
  eventId: string | null;
  kind: string | null;
  date: string | null;
};

// Dated ones first, by date; then the ones without a date, by name.
export function listCourseAssessments(db: Db, courseId: string): AssessmentRow[] {
  return db
    .select({
      id: assessments.id,
      name: assessments.name,
      weight: assessments.weight,
      eventId: assessments.eventId,
      kind: events.kind,
      date: events.date,
    })
    .from(assessments)
    .leftJoin(events, eq(events.id, assessments.eventId))
    .where(eq(assessments.courseId, courseId))
    .orderBy(sql`${events.date} IS NULL`, asc(events.date), asc(assessments.nameKey))
    .all();
}

export type CreateAssessmentResult =
  | { ok: true; value: typeof assessments.$inferSelect }
  | { ok: false; reason: "duplicate_name" };

// With a date, the assessment gets its exam or assignment event on the
// calendar; without one, it has no event (and no kind) until a date is known.
export function createAssessment(db: Db, course: CourseRef, input: AssessmentInput): CreateAssessmentResult {
  try {
    return db.transaction(
      (tx) => {
        const event = input.date
          ? tx
              .insert(events)
              .values({ termId: course.termId, courseId: course.id, kind: input.kind, title: input.name, date: input.date })
              .returning()
              .get()
          : undefined;
        const assessment = tx
          .insert(assessments)
          .values({
            termId: course.termId,
            courseId: course.id,
            ...nameFields(input.name),
            weight: input.weight,
            eventId: event?.id ?? null,
          })
          .returning()
          .get();
        return { ok: true as const, value: assessment };
      },
      { behavior: "immediate" },
    );
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate_name" };
    throw error;
  }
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

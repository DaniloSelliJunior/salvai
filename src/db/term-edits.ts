import { and, eq } from "drizzle-orm";
import type { TermPeriod } from "../domain/generate-lessons";
import { countLostMarks, summarizeLostMarks } from "../domain/lost-marks";
import { nameFields } from "../domain/name-key";
import type { TermInput } from "../domain/schemas";
import { slotsConflict, type SlotTimes } from "../domain/slot-conflict";
import { type TermDatesChange, changesNothing } from "../domain/term-dates";
import { syncTermLessonsIn, type Tx } from "./lessons";
import { findUserTerm } from "./materials";
import type { Db } from "./open";
import { courses, events, lessons, materials, scheduleSlots, terms } from "./schema";
import { save, type Term } from "./terms";

// Edit and delete a term (docs/especificacao.md, section 8). Each write is one
// transaction that checks the owner first.

type Refusal =
  | { ok: false; reason: "not_found" | "duplicate_name" }
  // With these dates, two classes of a course would be at the same time.
  | { ok: false; reason: "slot_conflict"; courseName: string; slots: [SlotTimes, SlotTimes] }
  | { ok: false; reason: "needs_confirmation"; change: TermDatesChange };

export type UpdateTermResult = { ok: true; value: Term } | Refusal;

// Thrown to leave the transaction without writing.
class Refused extends Error {
  constructor(readonly result: Refusal) {
    super(result.reason);
  }
}

// New dates recalculate the lessons. What would disappear or be left outside
// is counted first, and nothing is saved until the student confirms.
export function updateTerm(db: Db, userId: string, termId: string, input: TermInput, { confirmed = false } = {}): UpdateTermResult {
  try {
    return save(() =>
      db.transaction(
        (tx) => {
          const term = findUserTerm(tx, userId, termId);
          if (!term) return undefined;
          const datesChanged = term.startDate !== input.startDate || term.endDate !== input.endDate;
          const updated = tx
            .update(terms)
            .set({ ...nameFields(input.name), startDate: input.startDate, endDate: input.endDate })
            .where(eq(terms.id, termId))
            .returning()
            .get();
          if (!datesChanged) return updated;
          refuseSlotConflicts(tx, termId, input);
          const change = datesChange(tx, term, input);
          if (!confirmed && !changesNothing(change)) throw new Refused({ ok: false, reason: "needs_confirmation", change });
          syncTermLessonsIn(tx, termId);
          return updated;
        },
        { behavior: "immediate" },
      ),
    );
  } catch (error) {
    if (error instanceof Refused) return error.result;
    throw error;
  }
}

// Rare: two slots that only touch outside the dates the term had until now.
function refuseSlotConflicts(tx: Tx, termId: string, period: TermPeriod) {
  const rows = tx
    .select({ slot: scheduleSlots, courseName: courses.name })
    .from(scheduleSlots)
    .innerJoin(courses, eq(courses.id, scheduleSlots.courseId))
    .where(eq(scheduleSlots.termId, termId))
    .all();
  rows.forEach(({ slot, courseName }, index) => {
    const other = rows.slice(index + 1).find((row) => slotsConflict(slot, row.slot, period));
    if (other) throw new Refused({ ok: false, reason: "slot_conflict", courseName, slots: [slot, other.slot] });
  });
}

function datesChange(tx: Tx, before: Term, after: TermPeriod): TermDatesChange {
  const slots = tx.select().from(scheduleSlots).where(eq(scheduleSlots.termId, before.id)).all();
  const dated = tx.select({ kind: events.kind, date: events.date }).from(events).where(eq(events.termId, before.id)).all();
  const holidays = dated.filter((event) => event.kind === "holiday");
  const existing = tx
    .select({ slotId: lessons.slotId, date: lessons.date, attendance: lessons.attendance, hoursOverride: lessons.hoursOverride })
    .from(lessons)
    .innerJoin(scheduleSlots, eq(scheduleSlots.id, lessons.slotId))
    .where(eq(scheduleSlots.termId, before.id))
    .all();
  const lost = (rows: typeof existing) =>
    rows.length === 0 ? summarizeLostMarks([]) : countLostMarks(rows, after, slots, holidays.map((holiday) => holiday.date));
  const inside = (period: TermPeriod, date: string) => period.startDate <= date && date <= period.endDate;
  // Something already outside does not leave again.
  const leaves = (event: { date: string }) => inside(before, event.date) && !inside(after, event.date);
  return {
    lessons: lost(existing).lessons,
    lostMarks: lost(existing.filter((lesson) => lesson.attendance !== null || lesson.hoursOverride !== null)),
    assessments: dated.filter((event) => (event.kind === "exam" || event.kind === "assignment") && leaves(event)).length,
    holidays: holidays.filter(leaves).length,
  };
}

// What decides if "Apagar semestre" is offered, and what its question says.
export type TermContents = { empty: boolean; holidays: number };

export function termContents(db: Db | Tx, termId: string): TermContents {
  const course = db.select({ id: courses.id }).from(courses).where(eq(courses.termId, termId)).limit(1).get();
  const file = db.select({ id: materials.id }).from(materials).where(eq(materials.termId, termId)).limit(1).get();
  const holidays = db
    .select({ id: events.id })
    .from(events)
    .where(and(eq(events.termId, termId), eq(events.kind, "holiday")))
    .all();
  return { empty: !course && !file, holidays: holidays.length };
}

// Only a term without courses and without files; its holidays go with it.
export function deleteTerm(db: Db, userId: string, termId: string): { ok: true } | { ok: false; reason: "not_found" | "not_empty" } {
  return db.transaction(
    (tx) => {
      if (!findUserTerm(tx, userId, termId)) return { ok: false, reason: "not_found" };
      if (!termContents(tx, termId).empty) return { ok: false, reason: "not_empty" };
      tx.delete(events).where(eq(events.termId, termId)).run();
      tx.delete(terms).where(eq(terms.id, termId)).run();
      return { ok: true };
    },
    { behavior: "immediate" },
  );
}

import { and, eq, isNotNull, or } from "drizzle-orm";
import type { ScheduleSlotInput } from "../domain/generate-lessons";
import { countLostMarks, type LostMarks, summarizeLostMarks } from "../domain/lost-marks";
import type { Tx } from "./lessons";
import { events, lessons, scheduleSlots, terms } from "./schema";

// Changing a slot or adding a holiday removes lessons, and the attendance
// mark and the corrected hours go with them (docs/especificacao.md, section 9). The write
// counts them first, in its own transaction, and stops until the student
// confirms.

const typedByStudent = or(isNotNull(lessons.attendance), isNotNull(lessons.hoursOverride));

export type LostMarksOption = { confirmLostMarks?: boolean };

// Thrown, not returned, so the transaction undoes itself and no caller can
// ignore it: losing marks always needs the option above.
export class MarksWouldBeLostError extends Error {
  constructor(readonly lostMarks: LostMarks) {
    super(`Aulas com marca ou horas corrigidas que seriam apagadas: ${lostMarks.lessons}`);
    this.name = "MarksWouldBeLostError";
  }
}

export function requireNoLostMarks(lostMarks: LostMarks, { confirmLostMarks = false }: LostMarksOption) {
  if (lostMarks.lessons > 0 && !confirmLostMarks) throw new MarksWouldBeLostError(lostMarks);
}

function termCalendar(tx: Tx, termId: string) {
  const term = tx.select().from(terms).where(eq(terms.id, termId)).get();
  if (!term) throw new Error(`Semestre não encontrado: ${termId}`);
  return {
    term,
    slots: tx.select().from(scheduleSlots).where(eq(scheduleSlots.termId, termId)).all(),
    holidays: tx
      .select({ id: events.id, date: events.date })
      .from(events)
      .where(and(eq(events.termId, termId), eq(events.kind, "holiday")))
      .all(),
    marked: tx
      .select({ slotId: lessons.slotId, date: lessons.date, hoursOverride: lessons.hoursOverride })
      .from(lessons)
      .innerJoin(scheduleSlots, eq(scheduleSlots.id, lessons.slotId))
      .where(and(eq(scheduleSlots.termId, termId), typedByStudent))
      .all(),
  };
}

// `change`: what the slot will become (shortened by replaceSlotFrom(), or
// edited). Lessons of a new slot have nothing typed, so they do not matter here.
export function countMarkedLessonsLostBySlotChange(
  tx: Tx,
  termId: string,
  slotId: string,
  change: Partial<Omit<ScheduleSlotInput, "id" | "courseId">>,
): LostMarks {
  const { term, slots, holidays, marked } = termCalendar(tx, termId);
  return countLostMarks(
    marked,
    term,
    slots.map((slot) => (slot.id === slotId ? { ...slot, ...change } : slot)),
    holidays.map((holiday) => holiday.date),
  );
}

// Removing the slot takes every lesson of it.
export function countMarkedLessonsOfSlot(tx: Tx, slotId: string): LostMarks {
  const lost = tx
    .select({ hoursOverride: lessons.hoursOverride })
    .from(lessons)
    .where(and(eq(lessons.slotId, slotId), typedByStudent))
    .all();
  return summarizeLostMarks(lost);
}

// `movedHolidayId`: a holiday that leaves its old date (edited, not created).
export function countMarkedLessonsLostByHoliday(
  tx: Tx,
  termId: string,
  dates: readonly string[],
  movedHolidayId?: string,
): LostMarks {
  const { term, slots, holidays, marked } = termCalendar(tx, termId);
  const staying = holidays.filter((holiday) => holiday.id !== movedHolidayId).map((holiday) => holiday.date);
  return countLostMarks(marked, term, slots, [...staying, ...dates]);
}

// Lessons of a term, generated from the schedule slots (AGENTS.md, sections 8
// and 13, stage 2, step 2). Pure: no database, no clock, no time zone.
//
// - A slot repeats every week on its weekday, from its start to its end of
//   validity, both days included. Empty validity means "the whole term", and
//   a validity that goes past the term is cut to the term.
// - A schedule change from a date is two slots: the old one valid until the
//   day before, the new one valid from that date. So the change day has only
//   the new lesson.
// - Holidays remove every lesson on that day.
// - Two slots of the same course on the same weekday give two lessons that day.

import { fromDayNumber, isoWeekday, toDayNumber } from "./calendar-date";

export type ScheduleSlotInput = {
  id: string;
  courseId: string;
  weekday: number; // ISO 8601: 1 = Monday ... 7 = Sunday
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  location: string | null;
  validFrom: string | null; // "YYYY-MM-DD"; null = term start
  validUntil: string | null; // "YYYY-MM-DD"; null = term end
};

export type TermPeriod = { startDate: string; endDate: string };

export type GeneratedLesson = {
  slotId: string;
  courseId: string;
  date: string; // "YYYY-MM-DD"
  startTime: string;
  endTime: string;
  location: string | null;
};

export function generateLessons(
  term: TermPeriod,
  slots: readonly ScheduleSlotInput[],
  holidays: readonly string[],
): GeneratedLesson[] {
  const termStart = toDayNumber(term.startDate);
  const termEnd = toDayNumber(term.endDate);
  const holidayDays = new Set(holidays.map(toDayNumber));
  const lessons: GeneratedLesson[] = [];

  for (const slot of slots) {
    if (!Number.isInteger(slot.weekday) || slot.weekday < 1 || slot.weekday > 7) {
      throw new Error(`Dia da semana inválido no horário ${slot.id}: ${slot.weekday}.`);
    }
    const from = Math.max(termStart, slot.validFrom ? toDayNumber(slot.validFrom) : termStart);
    const until = Math.min(termEnd, slot.validUntil ? toDayNumber(slot.validUntil) : termEnd);

    // First day on or after `from` that falls on the slot's weekday.
    const first = from + ((slot.weekday - isoWeekday(from) + 7) % 7);
    for (let day = first; day <= until; day += 7) {
      if (holidayDays.has(day)) continue;
      lessons.push({
        slotId: slot.id,
        courseId: slot.courseId,
        date: fromDayNumber(day),
        startTime: slot.startTime,
        endTime: slot.endTime,
        location: slot.location,
      });
    }
  }

  // Same order the weekly list shows: by day, then by time.
  return lessons.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.startTime.localeCompare(b.startTime) ||
      a.courseId.localeCompare(b.courseId) ||
      a.slotId.localeCompare(b.slotId),
  );
}

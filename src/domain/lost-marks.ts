import { generateLessons, type ScheduleSlotInput, type TermPeriod } from "./generate-lessons";

// How many marked lessons stop existing with these slots and holidays
// (AGENTS.md, section 9). Pure, and the same comparison as syncTermLessonsIn():
// a lesson stays while generateLessons() still gives its (slot, date).
export function countLostMarks(
  marked: readonly { slotId: string; date: string }[],
  term: TermPeriod,
  slots: readonly ScheduleSlotInput[],
  holidays: readonly string[],
): number {
  if (marked.length === 0) return 0;
  const kept = new Set(generateLessons(term, slots, holidays).map((lesson) => `${lesson.slotId}|${lesson.date}`));
  return marked.filter((lesson) => !kept.has(`${lesson.slotId}|${lesson.date}`)).length;
}

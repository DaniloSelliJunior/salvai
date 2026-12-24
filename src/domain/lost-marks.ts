import { generateLessons, type ScheduleSlotInput, type TermPeriod } from "./generate-lessons";

// What the student typed in a lesson: the attendance mark, the corrected hours
// or both. "Marked" here means a lesson with any of them.
export type MarkedLessonRow = { slotId: string; date: string; hoursOverride: number | null };

// Each lesson counts once. `withCorrectedHours`: how many of them also lose
// corrected hours, so the warning can say it.
export type LostMarks = { lessons: number; withCorrectedHours: number };

export function summarizeLostMarks(lost: readonly Pick<MarkedLessonRow, "hoursOverride">[]): LostMarks {
  return { lessons: lost.length, withCorrectedHours: lost.filter((lesson) => lesson.hoursOverride !== null).length };
}

// The warning never hides that corrected hours would go too.
export function lostMarksMessage({ lessons, withCorrectedHours }: LostMarks): string {
  const one = lessons === 1;
  const marks = one ? "a marca de presença" : "as marcas de presença";
  const what = withCorrectedHours > 0 ? `${marks} ou as horas corrigidas` : marks;
  return `Esta mudança apagaria ${what} de ${lessons} ${one ? "aula" : "aulas"}. Nada foi alterado.`;
}

// How many marked lessons stop existing with these slots and holidays
// (docs/especificacao.md, section 9). Pure, and the same comparison as syncTermLessonsIn():
// a lesson stays while generateLessons() still gives its (slot, date).
export function countLostMarks(
  marked: readonly MarkedLessonRow[],
  term: TermPeriod,
  slots: readonly ScheduleSlotInput[],
  holidays: readonly string[],
): LostMarks {
  if (marked.length === 0) return summarizeLostMarks([]);
  const kept = new Set(generateLessons(term, slots, holidays).map((lesson) => `${lesson.slotId}|${lesson.date}`));
  return summarizeLostMarks(marked.filter((lesson) => !kept.has(`${lesson.slotId}|${lesson.date}`)));
}

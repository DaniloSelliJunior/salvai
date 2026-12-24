import { fromDayNumber, isRealDate, toDayNumber } from "./calendar-date";
import type { LostMarks } from "./lost-marks";

// The dates of a term: what looks wrong while they are typed, and what a
// change of dates does to what is already there (docs/especificacao.md, section 8). Pure.

// The same day `months` later, or the last day of that month (31/12 + 2 = 28/02).
function addMonths(iso: string, months: number): number {
  const [year, month, day] = iso.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const first = (i: number) => toDayNumber(`${String(Math.floor(i / 12)).padStart(4, "0")}-${String((i % 12) + 1).padStart(2, "0")}-01`);
  return Math.min(first(index) + day - 1, first(index + 1) - 1);
}

const brDate = (iso: string) => iso.split("-").reverse().join("/");

// Sentences for dates that are allowed but unusual: less than 2 months, more
// than 8, or already over. They never block. Both ends count: 01/02 to 31/03
// is exactly 2 months.
export function termDatesNotice(startDate: string, endDate: string, today: string): string[] {
  if (!isRealDate(startDate) || !isRealDate(endDate) || endDate <= startDate) return [];
  const dayAfter = toDayNumber(endDate) + 1;
  const lines: string[] = [];
  if (dayAfter < addMonths(startDate, 2)) lines.push("Este semestre tem menos de 2 meses.");
  if (dayAfter > addMonths(startDate, 8)) lines.push("Este semestre tem mais de 8 meses.");
  if (toDayNumber(endDate) < toDayNumber(today)) lines.push(`Este semestre já terminou, em ${brDate(fromDayNumber(dayAfter - 1))}.`);
  return lines.length > 0 ? [...lines, "Confira as datas."] : [];
}

export type TermDatesChange = {
  lessons: number; // lessons that stop existing
  lostMarks: LostMarks; // those of them where the student typed something
  assessments: number; // inside the old dates, outside the new ones
  holidays: number;
};

export const changesNothing = (change: TermDatesChange) =>
  change.lessons === 0 && change.assessments === 0 && change.holidays === 0;

const counted = (total: number, one: string, many: string) => `${total} ${total === 1 ? one : many}`;

export function termDatesChangeMessage({ lessons, lostMarks, assessments, holidays }: TermDatesChange): string {
  const sentences: string[] = [];
  if (lessons > 0) {
    const typed = lostMarks.withCorrectedHours > 0 ? "com presença ou horas corrigidas" : "com presença marcada";
    const marks = lostMarks.lessons === 0 ? "" : lessons === 1 ? ` (${typed})` : ` (${lostMarks.lessons} ${typed})`;
    sentences.push(`${counted(lessons, "aula deixa", "aulas deixam")} de existir${marks}.`);
  }
  if (assessments + holidays > 0) {
    const what = [
      assessments > 0 && counted(assessments, "avaliação", "avaliações"),
      holidays > 0 && counted(holidays, "feriado", "feriados"),
    ].filter(Boolean);
    const verbs = assessments + holidays === 1 ? ["fica", "continua"] : ["ficam", "continuam"];
    sentences.push(`${what.join(" e ")} ${verbs[0]} fora do semestre, mas ${verbs[1]} no app.`);
  }
  return `${sentences.join(" ")} Nada foi alterado ainda.`;
}

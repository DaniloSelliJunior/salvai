import { type AttendanceSummary, type CourseLesson, type MarkedLesson, attendanceSummary } from "./attendance";
import { isoWeekday, toDayNumber } from "./calendar-date";
import { type AttendanceInput, round2 } from "./grading/compute-grades";
import { ATTENDANCE_LABELS, type AttendanceSituation } from "./grading/status-labels";
import { weekdayName } from "./slot-conflict";

// What the "Presença" card shows (AGENTS.md, section 7.6), from the lessons
// and attendanceSummary(). Pure: no number is calculated here a second time,
// they only become rows and sentences.

export type LessonRow = {
  id: string;
  name: string; // "12/11, quinta": which lesson a button is about
  dayMonth: string;
  weekday: string;
  time: string; // "08:00–12:00"
  hours: number; // the corrected length, when there is one
  slotHours: number;
  corrected: boolean;
  mark: MarkedLesson["mark"];
  absenceHours: number | null;
};

export type AttendanceUsage = {
  situation: AttendanceSituation;
  label: string;
  sentence: string;
  usedPercent: number; // 0 to 100, for the bar
  calculation: string[]; // "Ver conta", one line each
};

export type AttendanceView = {
  usage: AttendanceUsage | null; // null = something is missing
  missing: string[]; // "Falta a carga horária da disciplina."
  unmarkedText: string | null;
  past: LessonRow[]; // until today, the latest first
  upcoming: LessonRow[]; // the next one first
};

const MISSING = {
  workloadHours: "Falta a carga horária da disciplina.",
  minimumAttendance: "Falta a presença mínima.",
};

const number = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const hours = (value: number) => `${number(value)} h`;
const percent = (fraction: number) => `${number(fraction * 100)}%`;

// The summary and the view of a course at once, and what computeGrades()
// needs from them.
export function courseAttendance(
  course: { workloadHours: number | null; minimumAttendance: number | null; lessons: readonly CourseLesson[] },
  today: string,
): { summary: AttendanceSummary; view: AttendanceView; input: AttendanceInput } {
  const { workloadHours, minimumAttendance, lessons } = course;
  const summary = attendanceSummary({ workloadHours, minimumAttendance, lessons, today });
  return {
    summary,
    view: buildAttendanceView({ summary, lessons, today, workloadHours, minimumAttendance }),
    input: { attended: summary.known ? summary.attendance : null, minimum: minimumAttendance },
  };
}

export function buildAttendanceView({
  summary,
  lessons,
  today,
  workloadHours,
  minimumAttendance,
}: {
  summary: AttendanceSummary;
  lessons: readonly CourseLesson[];
  today: string;
  workloadHours: number | null;
  minimumAttendance: number | null;
}): AttendanceView {
  const perDay = new Map<string, number>();
  for (const { date } of lessons) perDay.set(date, (perDay.get(date) ?? 0) + 1);
  const sorted = [...lessons].sort((a, b) => (a.date + a.startTime < b.date + b.startTime ? -1 : 1));
  const rows = (keep: (lesson: CourseLesson) => boolean) =>
    sorted.filter(keep).map((lesson) => toRow(lesson, (perDay.get(lesson.date) ?? 0) > 1));

  const unmarked = summary.unmarkedPastLessons;
  return {
    usage: summary.known ? toUsage(summary, workloadHours ?? 0, minimumAttendance ?? 0) : null,
    missing: summary.known ? [] : summary.missing.map((what) => MISSING[what]),
    unmarkedText:
      unmarked === 0
        ? null
        : unmarked === 1
          ? "1 aula sem marca. Ela não conta como falta."
          : `${unmarked} aulas sem marca. Elas não contam como falta.`,
    past: rows((lesson) => lesson.date <= today).reverse(),
    upcoming: rows((lesson) => lesson.date > today),
  };
}

function toRow(lesson: CourseLesson, sharesDay: boolean): LessonRow {
  const [, month, day] = lesson.date.split("-");
  const dayMonth = `${day}/${month}`;
  const weekday = weekdayName(isoWeekday(toDayNumber(lesson.date)));
  return {
    id: lesson.id,
    // Two lessons on the same day need the time to be told apart.
    name: `${dayMonth}, ${weekday}${sharesDay ? `, ${lesson.startTime}` : ""}`,
    dayMonth,
    weekday,
    time: `${lesson.startTime}–${lesson.endTime}`,
    hours: lesson.hoursOverride ?? lesson.hours,
    slotHours: lesson.hours,
    corrected: lesson.hoursOverride != null,
    mark: lesson.mark,
    absenceHours: lesson.mark === "partial" ? lesson.absenceHours : null,
  };
}

function toUsage(
  summary: Extract<AttendanceSummary, { known: true }>,
  workloadHours: number,
  minimumAttendance: number,
): AttendanceUsage {
  const { allowedHours, missedHours, situation, typicalLessonHours: typical } = summary;
  const calculation = [
    `Carga horária: ${hours(workloadHours)}`,
    `Presença mínima: ${percent(minimumAttendance)}`,
    `Horas permitidas de falta: (100% − ${percent(minimumAttendance)}) × ${hours(workloadHours)} = ${hours(allowedHours)}`,
    `Horas faltadas: ${hours(missedHours)}`,
  ];
  if (typical !== null)
    calculation.push(
      `Aula usada para converter em aulas: ${hours(typical)}, a duração mais comum na disciplina`,
      `Aulas inteiras que cabem no limite: ${hours(allowedHours)} ÷ ${hours(typical)} = ${summary.allowedAbsences}, sem contar a sobra`,
    );
  return {
    situation,
    label: ATTENDANCE_LABELS[situation],
    sentence: `Você faltou ${hours(missedHours)} de ${hours(allowedHours)} permitidas. ${whatIsLeft(summary)}`,
    usedPercent: missedHours === 0 ? 0 : Math.min(100, Math.round((missedHours / allowedHours) * 100)),
    calculation,
  };
}

function whatIsLeft(summary: Extract<AttendanceSummary, { known: true }>): string {
  const { allowedHours, missedHours, hoursLeft, absencesLeft, typicalLessonHours: typical } = summary;
  if (summary.situation === "exceeded") return `Passou ${hours(round2(missedHours - allowedHours))} do limite.`;
  if (hoursLeft === 0) return "Não pode faltar mais.";
  const left = `Ainda pode faltar ${hours(hoursLeft)}`;
  if (typical === null || absencesLeft === null) return `${left}.`;
  if (absencesLeft === 0) return `${left} (menos que uma aula de ${hours(typical)}).`;
  return `${left} (cerca de ${absencesLeft} ${absencesLeft === 1 ? "aula" : "aulas"} de ${hours(typical)}).`;
}

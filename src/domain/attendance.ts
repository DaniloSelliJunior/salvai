import { round2 } from "./grading/compute-grades";

// Attendance of a course, counted in hours over the lessons of the schedule
// (docs/especificacao.md, section 9). Pure: no database, no clock, never the AI.
//
// Everything is in clock hours. Arriving late is not an absence, so it has no
// mark. Holidays have no lesson, and "no_class" never changes the workload or
// the limit: both come from the course, not from adding up the lessons.

export const MAX_LESSON_HOURS = 24;
export const WHOLE_HOURS_MESSAGE = "Informe as horas em número inteiro, a partir de 1.";
export const LESSON_TOO_LONG_MESSAGE = `Uma aula pode ter até ${MAX_LESSON_HOURS} h.`;
export const tooManyHoursMessage = (hours: number) => `Esta aula tem ${hours} h. Informe de 1 a ${hours}.`;

export type MarkedLesson = {
  date: string; // "YYYY-MM-DD"
  hours: number; // from the slot: lessonHours()
  hoursOverride?: number | null; // corrected by the student; wins when present
} & (
  | { mark: "attended" | "absent" | "no_class" | null } // null = not marked yet
  | { mark: "partial"; absenceHours: number }
);

// `unmarkedPastLessons`: lessons until today, today included, without a mark.
// They do not count as absences; the screen warns about them. A future lesson
// is never one of them.
export type AttendanceSummary = { unmarkedPastLessons: number } & (
  | { known: false; missing: ("workloadHours" | "minimumAttendance")[] }
  | {
      known: true;
      allowedHours: number; // (1 - minimum attendance) x workload
      missedHours: number;
      hoursLeft: number; // never below 0
      typicalLessonHours: number | null; // null without lessons
      allowedAbsences: number | null; // whole lessons, by the typical length
      absencesLeft: number | null;
      // at_limit: within the limit, but one more typical lesson goes over it.
      situation: "ok" | "at_limit" | "exceeded";
      // Fraction of the workload if nothing else is missed: what
      // computeGrades() receives.
      attendance: number;
    }
);

// A lesson as the attendance card lists it.
export type CourseLesson = MarkedLesson & { id: string; startTime: string; endTime: string };

// Hours typed by the student: a whole number from 1 to `max`. The Server
// Function checks the number again.
export function parseWholeHours(text: string, max: number, tooMany: string): { ok: true; hours: number } | { ok: false; message: string } {
  const value = text.trim();
  if (!/^\d+$/.test(value) || Number(value) < 1) return { ok: false, message: WHOLE_HOURS_MESSAGE };
  return Number(value) > max ? { ok: false, message: tooMany } : { ok: true, hours: Number(value) };
}

const hoursOf = (lesson: MarkedLesson) => lesson.hoursOverride ?? lesson.hours;

// Length of a lesson in whole clock hours, half an hour up, at least 1.
// Times are "HH:MM" with the end after the start, as the schedule keeps them.
export function lessonHours(start: string, end: string): number {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return Math.max(1, Math.round((minutes(end) - minutes(start)) / 60));
}

// The most common length. In a tie, the longest: it promises fewer absences.
function typicalHours(lessons: readonly MarkedLesson[]): number | null {
  const counts = new Map<number, number>();
  for (const lesson of lessons) {
    const hours = hoursOf(lesson);
    if (lesson.mark !== "no_class" && hours > 0) counts.set(hours, (counts.get(hours) ?? 0) + 1);
  }
  const [typical] = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  return typical?.[0] ?? null;
}

function hoursMissed(lesson: MarkedLesson): number {
  if (lesson.mark === "absent") return hoursOf(lesson);
  if (lesson.mark === "partial") return Math.min(lesson.absenceHours, hoursOf(lesson));
  return 0;
}

export function attendanceSummary({
  workloadHours,
  minimumAttendance,
  lessons,
  today,
}: {
  workloadHours: number | null;
  minimumAttendance: number | null;
  lessons: readonly MarkedLesson[];
  today: string; // "YYYY-MM-DD"
}): AttendanceSummary {
  const unmarkedPastLessons = lessons.filter((lesson) => lesson.mark === null && lesson.date <= today).length;
  if (workloadHours === null || minimumAttendance === null) {
    const missing: ("workloadHours" | "minimumAttendance")[] = [];
    if (workloadHours === null) missing.push("workloadHours");
    if (minimumAttendance === null) missing.push("minimumAttendance");
    return { known: false, missing, unmarkedPastLessons };
  }

  // Rounded before the floor: (1 - 0.9) x 60 is 5.999999999999998 in binary.
  const allowedHours = round2((1 - minimumAttendance) * workloadHours);
  const missedHours = round2(lessons.reduce((total, lesson) => total + hoursMissed(lesson), 0));
  const hoursLeft = Math.max(0, round2(allowedHours - missedHours));
  const typicalLessonHours = typicalHours(lessons);
  const wholeLessons = (hours: number) => (typicalLessonHours === null ? null : Math.floor(hours / typicalLessonHours));
  const absencesLeft = wholeLessons(hoursLeft);

  return {
    known: true,
    unmarkedPastLessons,
    allowedHours,
    missedHours,
    hoursLeft,
    typicalLessonHours,
    allowedAbsences: wholeLessons(allowedHours),
    absencesLeft,
    situation:
      missedHours > allowedHours ? "exceeded" : hoursLeft === 0 || absencesLeft === 0 ? "at_limit" : "ok",
    attendance: Math.max(0, 1 - missedHours / workloadHours),
  };
}

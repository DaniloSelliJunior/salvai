import type { Resolution } from "./reading-review";
import { nameKey } from "./name-key";
import { minimumAttendancePercent, professorText } from "./schemas";
import type { SyllabusDraft } from "./syllabus-draft";
import { parseMinimumAttendanceText } from "./transcribed-values";

// The professor and the minimum attendance of the course, in the review of a
// plan (docs/especificacao.md, section 7.3). The AI only copied the text; the number comes
// from parseMinimumAttendanceText(). The screen and the server decide with the
// same reviewProfessor() and reviewMinimumAttendance().

export type CourseField = { value: string; resolution: Resolution | null };

// How the value of the field came out of the text of the plan.
//   copied:     written like that;
//   computed:   the plan gives the absences; `absences` is what it says, in %;
//   unread:     there is a text, but no single percentage in it;
//   absent:     the plan says nothing.
export type CourseFieldSource =
  | { type: "copied"; text: string; page: number | null }
  | { type: "computed"; text: string; page: number | null; absences: string }
  | { type: "unread"; text: string; page: number | null }
  | { type: "absent" };

export type CourseDataState = {
  professor: CourseField & { source: CourseFieldSource };
  minimumAttendance: CourseField & { source: CourseFieldSource };
};

const percent = (value: number) => String(value).replace(".", ",");

// From what the draft always kept, so a reading made before these fields
// existed gets them too.
export function courseDataState(draft: SyllabusDraft): CourseDataState {
  const professor = draft.response.professor?.trim() || null;
  return {
    professor: {
      value: professor ?? "",
      resolution: null,
      source: professor ? { type: "copied", text: professor, page: null } : { type: "absent" },
    },
    minimumAttendance: attendanceField(draft),
  };
}

function attendanceField({ absenceLimit }: SyllabusDraft): CourseDataState["minimumAttendance"] {
  if (!absenceLimit) return { value: "", resolution: null, source: { type: "absent" } };
  const { text, page } = absenceLimit;
  const reading = parseMinimumAttendanceText(text);
  if (reading.kind === "unrecognized") return { value: "", resolution: null, source: { type: "unread", text, page } };
  return {
    value: percent(reading.percent),
    resolution: null,
    source:
      reading.absences === null
        ? { type: "copied", text, page }
        : { type: "computed", text, page, absences: percent(reading.absences) },
  };
}

export type ReviewedCourseField<T> = {
  current: T | null; // what the course has
  read: T | null; // what the field says
  error: string | null;
  conflict: boolean; // both, and different: the student chooses
  pending: boolean; // blocks "Confirmar"
  toSave: T | null; // null: the course stays as it is
};

type Parsed<T> = { success: true; data: T | null } | { success: false; error: { issues: { message: string }[] } };

// An empty field never erases what the course has.
function review<T>(parsed: Parsed<T>, current: T | null, resolution: Resolution | null, same: (a: T, b: T) => boolean): ReviewedCourseField<T> {
  if (!parsed.success)
    return { current, read: null, error: parsed.error.issues[0]?.message ?? "Valor inválido.", conflict: false, pending: true, toSave: null };
  const read = parsed.data;
  const conflict = read !== null && current !== null && !same(read, current);
  const uses = conflict ? resolution === "plan" : current === null;
  return { current, read, error: null, conflict, pending: conflict && resolution === null, toSave: uses ? read : null };
}

export const reviewProfessor = (field: CourseField, current: string | null) =>
  review<string>(professorText.safeParse(field.value), current, field.resolution, (a, b) => nameKey(a) === nameKey(b));

// Compared with two decimals of a percentage, like the weights.
export const reviewMinimumAttendance = (field: CourseField, current: number | null) =>
  review<number>(minimumAttendancePercent.safeParse(field.value), current, field.resolution, (a, b) => Math.abs(a - b) < 0.00005);

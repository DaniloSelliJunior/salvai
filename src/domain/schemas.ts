import { z } from "zod";
import { LESSON_TOO_LONG_MESSAGE, MAX_LESSON_HOURS, WHOLE_HOURS_MESSAGE } from "./attendance";
import { isRealDate } from "./calendar-date";
import type { TermPeriod } from "./generate-lessons";
import { ORIGINAL_NAME_MAX } from "./original-name";
import type { SlotChange } from "./replace-slot";

// What the forms accept. The database repeats the critical rules (unique
// names, end after start, date shape); these give friendly messages before
// reaching it.

const name = (what: string, max: number) =>
  z
    .string({ error: `Informe o nome ${what}.` })
    .trim()
    .min(1, { error: `Informe o nome ${what}.` })
    .max(max, { error: `O nome ${what} pode ter até ${max} caracteres.` });

// Every calendar date passes through toDayNumber() before reaching the
// database (docs/especificacao.md, section 4): see isRealDate() in calendar-date.ts.
export { isRealDate };

const isoDate = (label: string) => {
  const error = `Informe uma data de ${label} válida.`;
  return z.string({ error }).refine(isRealDate, { error });
};

// An optional date field: empty becomes null.
const optionalIsoDate = (label: string) =>
  z
    .string()
    .trim()
    .default("")
    .refine((value) => value === "" || isRealDate(value), { error: `Informe uma data de ${label} válida.` })
    .transform((value) => value || null);

// An optional text field: empty becomes null.
const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `${label} pode ter até ${max} caracteres.` })
    .default("")
    .transform((value) => value || null);

const brDate = (iso: string) => iso.split("-").reverse().join("/");

// Refuses dates outside the term, so a typo in the year does not create a
// slot or event nobody will ever see.
function checkInsideTerm(term: TermPeriod, ctx: z.RefinementCtx, field: string, date: string | null) {
  if (date === null || (date >= term.startDate && date <= term.endDate)) return;
  ctx.addIssue({
    code: "custom",
    message: `Escolha uma data dentro do semestre (${brDate(term.startDate)} a ${brDate(term.endDate)}).`,
    path: [field],
  });
}

const termNameSchema = name("do semestre", 40);

export const termSchema = z
  .object({
    name: termNameSchema,
    startDate: isoDate("início"),
    endDate: isoDate("fim"),
  })
  .refine((term) => term.endDate > term.startDate, {
    error: "O fim do semestre precisa ser depois do início.",
    path: ["endDate"],
  });
export type TermInput = z.infer<typeof termSchema>;

export const courseNameSchema = name("da disciplina", 80);

// Optional: an empty field becomes null.
export const professorText = z
  .string()
  .trim()
  .max(80, { error: "O nome do professor pode ter até 80 caracteres." })
  .transform((value) => value || null);

export const courseSchema = z.object({
  name: courseNameSchema,
  professor: professorText.nullable().default(null),
});
export type CourseInput = z.infer<typeof courseSchema>;

export const materialNameSchema = name("do arquivo", ORIGINAL_NAME_MAX);

// ---- Calendar (stage 2): schedule slots, holidays, assessments ----

const time = (label: string) =>
  z
    .string({ error: `Informe a hora de ${label}.` })
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: `Informe a hora de ${label} (HH:MM).` });

// A weekly class. The conflict with other slots of the course is checked
// against the database (domain/slot-conflict.ts), not here.
export function slotSchema(term: TermPeriod) {
  return z
    .object({
      weekday: z.coerce
        .number({ error: "Escolha o dia da semana." })
        .int({ error: "Escolha o dia da semana." })
        .min(1, { error: "Escolha o dia da semana." })
        .max(7, { error: "Escolha o dia da semana." }),
      startTime: time("início"),
      endTime: time("fim"),
      location: optionalText("O local", 80),
      validFrom: optionalIsoDate("início da validade"),
      validUntil: optionalIsoDate("fim da validade"),
    })
    .superRefine((slot, ctx) => {
      if (slot.endTime <= slot.startTime) {
        ctx.addIssue({ code: "custom", message: "A aula precisa terminar depois de começar.", path: ["endTime"] });
      }
      checkInsideTerm(term, ctx, "validFrom", slot.validFrom);
      checkInsideTerm(term, ctx, "validUntil", slot.validUntil);
      if (slot.validFrom && slot.validUntil && slot.validUntil < slot.validFrom) {
        ctx.addIssue({
          code: "custom",
          message: "O fim da validade precisa ser no mesmo dia ou depois do início.",
          path: ["validUntil"],
        });
      }
    });
}
export type SlotInput = z.infer<ReturnType<typeof slotSchema>>;

type RawSlotChange = Partial<Record<keyof SlotChange, string>>;

// The form that changes a class from a date on: a slot whose start is the
// date of the change, so the same slotSchema checks it. The date is required
// here, and the end of validity comes from the old slot, never from the form.
// The dialog (preview) and the Server Function read the form with it.
export function parseSlotChange(
  term: TermPeriod,
  raw: RawSlotChange,
): { ok: true; change: SlotChange } | { ok: false; errors: FieldErrors } {
  const { weekday, startTime, endTime, location, validFrom = "" } = raw;
  const parsed = slotSchema(term).safeParse({ weekday, startTime, endTime, location, validFrom });
  const errors = parsed.success ? {} : fieldErrors(parsed.error);
  if (!isRealDate(validFrom.trim())) errors.validFrom = "Informe a data da troca (dd/mm/aaaa).";
  if (!parsed.success || !parsed.data.validFrom) return { ok: false, errors };
  const data = parsed.data;
  return {
    ok: true,
    change: {
      validFrom: parsed.data.validFrom,
      weekday: data.weekday,
      startTime: data.startTime,
      endTime: data.endTime,
      location: data.location,
    },
  };
}

export function holidaySchema(term: TermPeriod) {
  return z
    .object({
      title: name("do feriado", 80),
      date: isoDate("feriado"),
    })
    .superRefine((holiday, ctx) => checkInsideTerm(term, ctx, "date", holiday.date));
}
export type HolidayInput = z.infer<ReturnType<typeof holidaySchema>>;

export const assessmentKinds = ["exam", "assignment"] as const;
export type AssessmentKind = (typeof assessmentKinds)[number];

// Weight typed as a percentage ("30" or "30,5"), stored as a fraction (0.3),
// the same unit as the grading rule (docs/especificacao.md, section 9). Empty = unknown.
const weightPercent = z
  .string()
  .trim()
  .default("")
  .transform((value, ctx) => {
    if (value === "") return null;
    const percent = Number(value.replace(",", "."));
    if (!/^\d+([.,]\d+)?$/.test(value) || !(percent > 0 && percent <= 100)) {
      ctx.addIssue({ code: "custom", message: "Informe o peso em %, de 0 a 100 (ex.: 30)." });
      return z.NEVER;
    }
    return percent / 100;
  });

// An exam or assignment. Without a date it has no event on the calendar.
export function assessmentSchema(term: TermPeriod) {
  return z
    .object({
      name: name("da avaliação", 80),
      kind: z.enum(assessmentKinds, { error: "Escolha se é prova ou trabalho." }),
      date: optionalIsoDate("avaliação"),
      weight: weightPercent,
    })
    .superRefine((assessment, ctx) => checkInsideTerm(term, ctx, "date", assessment.date));
}
export type AssessmentInput = z.infer<ReturnType<typeof assessmentSchema>>;

// ---- Attendance settings of a course (stage 3) ----

// Whole clock hours, typed ("60"). Empty = unknown.
export const workloadHoursText = z
  .string()
  .trim()
  .default("")
  .transform((value, ctx) => {
    if (value === "") return null;
    const hours = Number(value);
    if (!/^\d+$/.test(value) || hours < 1 || hours > 2000) {
      ctx.addIssue({ code: "custom", message: "Informe a carga horária em horas, um número inteiro (ex.: 60)." });
      return z.NEVER;
    }
    return hours;
  });

// Typed as a percentage ("75"), stored as a fraction (0.75). Empty = unknown.
export const minimumAttendancePercent = z
  .string()
  .trim()
  .default("")
  .transform((value, ctx) => {
    if (value === "") return null;
    const percent = Number(value.replace(",", "."));
    if (!/^\d+([.,]\d+)?$/.test(value) || percent > 100) {
      ctx.addIssue({ code: "custom", message: "Informe a presença mínima em %, de 0 a 100 (ex.: 75)." });
      return z.NEVER;
    }
    return percent / 100;
  });

export const attendanceSettingsSchema = z.object({
  workloadHours: workloadHoursText,
  minimumAttendance: minimumAttendancePercent,
});

// The mark of one lesson and its hours, as numbers. The limit that depends on
// the lesson (no more hours missed than it has) is checked in src/db/attendance.ts.
const wholeHours = z
  .number({ error: WHOLE_HOURS_MESSAGE })
  .int({ error: WHOLE_HOURS_MESSAGE })
  .min(1, { error: WHOLE_HOURS_MESSAGE })
  .max(MAX_LESSON_HOURS, { error: LESSON_TOO_LONG_MESSAGE })
  .nullable();

export const lessonMarkSchema = z.object({
  mark: z.enum(["attended", "absent", "partial", "no_class"], { error: "Escolha uma marca válida." }).nullable(),
  hours: wholeHours,
});
export const lessonHoursSchema = z.object({ hours: wholeHours });

// Field -> first message, the shape the forms display.
export type FieldErrors = Partial<Record<string, string>>;

export function fieldErrors(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    result[key] ??= issue.message;
  }
  return result;
}

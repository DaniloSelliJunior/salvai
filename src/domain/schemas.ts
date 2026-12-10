import { z } from "zod";

// What the forms accept for terms and courses. The database repeats the
// critical rules (unique names, end after start); these give friendly
// messages before reaching it.

const name = (what: string, max: number) =>
  z
    .string({ error: `Informe o nome ${what}.` })
    .trim()
    .min(1, { error: `Informe o nome ${what}.` })
    .max(max, { error: `O nome ${what} pode ter até ${max} caracteres.` });

const isoDate = (label: string) =>
  z.iso.date({ error: `Informe uma data de ${label} válida.` });

export const termNameSchema = name("do semestre", 40);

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

export const courseSchema = z.object({
  name: courseNameSchema,
  // Optional: an empty field becomes null.
  professor: z
    .string()
    .trim()
    .max(80, { error: "O nome do professor pode ter até 80 caracteres." })
    .transform((value) => value || null)
    .nullable()
    .default(null),
});
export type CourseInput = z.infer<typeof courseSchema>;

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

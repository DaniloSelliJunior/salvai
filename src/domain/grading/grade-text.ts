// A grade typed by the student: "7", "7,5" or "7.5", from 0 to the maximum of
// the assessment. Empty = no grade.
export type GradeTextReading = { ok: true; grade: number | null } | { ok: false; message: string };

export function parseGradeText(text: string, max: number): GradeTextReading {
  const value = text.trim();
  if (value === "") return { ok: true, grade: null };
  const grade = Number(value.replace(",", "."));
  if (!/^\d+([.,]\d+)?$/.test(value) || grade > max) return { ok: false, message: gradeRangeMessage(max) };
  return { ok: true, grade };
}

export const gradeRangeMessage = (max: number) => `Use um número de 0 a ${gradeInputText(max)}.`;

// 7.5 -> "7,5"; 10 -> "10". What the field shows.
export const gradeInputText = (grade: number | null) => (grade === null ? "" : String(grade).replace(".", ","));

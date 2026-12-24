// What the questions before deleting say (docs/especificacao.md, section 8): what goes
// away, what stays, in the right number. Pure.

import type { ReadingStatus } from "./ai-reading";

const OPEN_READING: Partial<Record<ReadingStatus, string>> = {
  pending: "A leitura que está na fila sai junto.",
  // The server refuses while the AI reads it (deleteMaterialRow()).
  running: "A IA está lendo este arquivo. A leitura sai junto, mas só dá para apagar quando ela terminar.",
  awaiting_review: "A leitura que espera a sua revisão sai junto, e nada dela será cadastrado.",
};

// `reading`: the state of the latest reading of the file, if there is one.
export function fileRemovalLines(use: { assessments: number; planRule: boolean }, reading: ReadingStatus | null): string[] {
  const lines = ["O arquivo sai do app e não dá para desfazer."];
  const open = reading && OPEN_READING[reading];
  if (open) lines.push(open);
  if (use.assessments === 1) lines.push("A avaliação lida dele continua, mas sem o link para o arquivo.");
  if (use.assessments > 1) lines.push(`As ${use.assessments} avaliações lidas dele continuam, mas sem o link para o arquivo.`);
  if (use.planRule) lines.push("A regra copiada do plano deixa de aparecer.");
  return lines;
}

// What a course holds. `typed`: lessons with an attendance mark, corrected
// hours or both; `withCorrectedHours`: how many of them have corrected hours.
export type CourseContents = {
  assessments: number;
  graded: number;
  slots: number;
  lessons: number;
  typed: number;
  withCorrectedHours: number;
  rule: boolean;
  workload: boolean;
  minimumAttendance: boolean;
  files: number;
};

const NO_UNDO = "Não dá para desfazer.";

// "3 avaliações (2 com nota)", "1 avaliação (com nota)", "2 horários".
function counted(total: number, one: string, many: string, detail = 0, what = ""): string {
  const base = `${total} ${total === 1 ? one : many}`;
  if (detail === 0) return base;
  return total === 1 ? `${base} (${what})` : `${base} (${detail} ${what})`;
}

export function courseRemovalLines(course: CourseContents): string[] {
  const typed = course.withCorrectedHours > 0 ? "com presença ou horas corrigidas" : "com presença marcada";
  const gone = [
    course.assessments > 0 && counted(course.assessments, "avaliação", "avaliações", course.graded, "com nota"),
    course.slots > 0 && "o horário",
    course.lessons > 0 && counted(course.lessons, "aula", "aulas", course.typed, typed),
    course.rule && "a regra da média",
    course.workload && "a carga horária",
    course.minimumAttendance && "a presença mínima",
  ].filter((part) => part !== false);
  const lines: string[] = [];
  if (gone.length > 0) {
    const list = new Intl.ListFormat("pt-BR", { type: "conjunction" }).format(gone);
    const single = gone.length === 1 && !(course.assessments > 1 || course.lessons > 1);
    lines.push(`${single ? "Sai" : "Saem"}: ${list}.`);
  }
  const files =
    course.files === 0
      ? ""
      : course.files === 1
        ? "O arquivo fica guardado no semestre. "
        : `Os ${course.files} arquivos ficam guardados no semestre. `;
  return [...lines, files + NO_UNDO];
}

export function termRemovalLines({ holidays }: { holidays: number }): string[] {
  const lines = ["O semestre sai do app e não dá para desfazer."];
  if (holidays === 1) lines.push("O feriado cadastrado nele sai junto.");
  if (holidays > 1) lines.push(`Os ${holidays} feriados cadastrados nele saem junto.`);
  return lines;
}

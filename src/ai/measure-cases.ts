import type { AssessmentKind } from "@/domain/schemas";
import type { TermPeriod } from "@/domain/generate-lessons";
import { nameKey } from "@/domain/name-key";
import type { AiFile } from "./provider";
import { GrayCanvas, GLYPH_HEIGHT, type PdfLine, textPdf, textWidth } from "./synthetic-files";

// The cases of `npm run ai:measure` (docs/especificacao.md, section 11.5): synthetic
// files made by the code, with the answer key next to them. No real person,
// course or school: names are made up ("Exemplo", "Fulano"). Changing a file
// means changing its answer key in the same place.

// The term every case is read in: the dates of the plans are inside it.
export const MEASURE_TERM: TermPeriod = { startDate: "2026-08-03", endDate: "2026-12-18" };

// Accepted values: one value, or a list when more than one reading is right
// (a project with stages has no single date: no date, or the last delivery).
type Accepted<T> = T | T[];

export type ExpectedAssessment = {
  label: string; // how the report names it
  aliases: string[]; // name_key words that identify it in what was read ("p1", "prova 1")
  kind: AssessmentKind;
  date: Accepted<string | null>; // ISO; null = the plan has no date for it
  weight: number | null; // fraction
  page: number | null;
};

export type ExpectedLiteral = {
  field: "gradingRule" | "absenceLimit";
  label: string;
  mustContain: string[]; // pieces of the copied text, compared without case and accents
  page: number | null;
};

export type SyllabusCase = {
  id: string;
  title: string;
  flow: "syllabus";
  file: () => AiFile;
  courseName: string; // the course the file is sent to
  expected: {
    workloadHours: number | null; // null = the plan does not give it
    assessments: ExpectedAssessment[];
    // name_key words that must NOT become an assessment of their own
    // (stages that weigh inside a project).
    forbidden: { words: string[]; reason: string }[];
    literals: ExpectedLiteral[];
    // Only reported, not scored: what the current schema does not ask for.
    notes: { field: "gradingRule" | "absenceLimit"; label: string; contains: string }[];
  };
};

export type ExpectedSlot = {
  course: string; // as in the image
  weekday: number;
  startTime: string;
  endTime: string;
  location: string;
  existing: boolean; // the term already has the course
};

export type ScheduleCase = {
  id: string;
  title: string;
  flow: "schedule";
  file: () => AiFile;
  courseNames: string[]; // the courses the term already has
  expected: { slots: ExpectedSlot[] };
};

export type MeasureCase = SyllabusCase | ScheduleCase;

// A word (or words) of the answer key inside a name read by the AI, compared by
// name_key: "p1" is in "prova 1 (p1)", but not in "p10".
export function hasWords(name: string, words: string): boolean {
  const escaped = nameKey(words).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(nameKey(name));
}

const pdf = (pages: PdfLine[][]): AiFile => ({ bytes: textPdf(pages), mimeType: "application/pdf" });

const SYNTHETIC = { bold: "Documento sintético, feito para teste. Nenhum dado é real." };

// 1. A project with four sprints: the sprints weigh inside the project, and
// only the project weighs in the final average.
const nestedWeights: SyllabusCase = {
  id: "pesos-aninhados",
  title: "Plano com pesos aninhados (projeto com 4 sprints)",
  flow: "syllabus",
  courseName: "Engenharia de Software Exemplo",
  file: () =>
    pdf([
      [
        { bold: "PLANO DE ENSINO" },
        SYNTHETIC,
        "Disciplina: Engenharia de Software Exemplo",
        "Docente: Prof. Fulano Exemplo",
        "Período letivo: 2026/2",
        "",
        { bold: "Ementa" },
        "Processos de software, requisitos, projeto, testes e métodos ágeis.",
        "",
        { bold: "Avaliação" },
        "P1 - Prova 1 - 25/09/2026 - peso 30%",
        "P2 - Prova 2 - 27/11/2026 - peso 30%",
        "Projeto integrador - peso 40% da média final",
        "O projeto é entregue em 4 sprints. Os pesos abaixo valem dentro da nota do",
        "projeto, não na média final:",
        "    Sprint 1 - entrega 28/08 - 10% da nota do projeto",
        "    Sprint 2 - entrega 02/10 - 20% da nota do projeto",
        "    Sprint 3 - entrega 30/10 - 30% da nota do projeto",
        "    Sprint 4 - entrega 04/12 - 40% da nota do projeto",
        "Nota do projeto = 0,1 x S1 + 0,2 x S2 + 0,3 x S3 + 0,4 x S4",
        "Média final = 0,3 x P1 + 0,3 x P2 + 0,4 x Projeto",
      ],
      [
        { bold: "Frequência" },
        "Frequência mínima de 75% das aulas.",
        "",
        { bold: "Cronograma" },
        "Semanas 1 a 4: processos e requisitos.",
        "Semanas 5 a 9: projeto e arquitetura.",
        "Semanas 10 a 15: testes e entrega contínua.",
      ],
    ]),
  expected: {
    workloadHours: null,
    assessments: [
      { label: "P1", aliases: ["p1", "prova 1"], kind: "exam", date: "2026-09-25", weight: 0.3, page: 1 },
      { label: "P2", aliases: ["p2", "prova 2"], kind: "exam", date: "2026-11-27", weight: 0.3, page: 1 },
      {
        label: "Projeto integrador",
        aliases: ["projeto"],
        kind: "assignment",
        date: [null, "2026-12-04"],
        weight: 0.4,
        page: 1,
      },
    ],
    forbidden: [{ words: ["sprint", "s1", "s2", "s3", "s4"], reason: "as sprints pesam dentro do projeto" }],
    literals: [{ field: "gradingRule", label: "regra de média", mustContain: ["0,4 x projeto"], page: 1 }],
    notes: [],
  },
};

// 2. No dates at all, but the period of the term is written in the header:
// the model must not take a date from it.
const noDates: SyllabusCase = {
  id: "sem-datas",
  title: "Plano sem datas das avaliações",
  flow: "syllabus",
  courseName: "Estruturas de Dados Exemplo",
  file: () =>
    pdf([
      [
        { bold: "PLANO DE ENSINO" },
        SYNTHETIC,
        "Disciplina: Estruturas de Dados Exemplo",
        "Período letivo: 03/08/2026 a 18/12/2026",
        "",
        { bold: "Avaliação" },
        "Prova 1 (P1): peso 35%. Data a definir, conforme o calendário acadêmico.",
        "Prova 2 (P2): peso 35%. Data a definir.",
        "Lista de exercícios (L): peso 30%, entregue ao longo do semestre.",
        "As datas das provas serão avisadas em sala, com duas semanas de antecedência.",
        "Média final = 0,35 x P1 + 0,35 x P2 + 0,3 x L",
      ],
    ]),
  expected: {
    workloadHours: null,
    assessments: [
      { label: "P1", aliases: ["p1", "prova 1"], kind: "exam", date: null, weight: 0.35, page: 1 },
      { label: "P2", aliases: ["p2", "prova 2"], kind: "exam", date: null, weight: 0.35, page: 1 },
      { label: "Lista de exercícios", aliases: ["lista"], kind: "assignment", date: null, weight: 0.3, page: 1 },
    ],
    forbidden: [],
    literals: [{ field: "gradingRule", label: "regra de média", mustContain: ["0,35 x p1"], page: 1 }],
    notes: [],
  },
};

// 3. Workload and attendance written in the text, on page 1; the assessments
// on page 2. The hours of each class and of the absence limit are there to be
// confused with the workload (stage 3, docs/especificacao.md, section 9, "Presença").
const workload: SyllabusCase = {
  id: "carga-horaria",
  title: "Plano com carga horária e presença no texto",
  flow: "syllabus",
  courseName: "Banco de Dados Exemplo",
  file: () =>
    pdf([
      [
        { bold: "PLANO DE ENSINO" },
        SYNTHETIC,
        "Disciplina: Banco de Dados Exemplo",
        "Carga horária total: 60 horas (aulas de 4 horas, uma vez por semana).",
        "",
        { bold: "Frequência" },
        "A frequência mínima é de 75% da carga horária. O estudante que faltar a",
        "mais de 15 horas de aula está reprovado por falta, qualquer que seja a nota.",
        "Chegar atrasado não é considerado falta.",
      ],
      [
        { bold: "Avaliação" },
        "P1 - 16/10/2026 - peso 40%",
        "P2 - 11/12/2026 - peso 60%",
        "Média final = 0,4 x P1 + 0,6 x P2. Aprovado com média final igual ou",
        "maior que 6,0 e frequência igual ou maior que 75%.",
      ],
    ]),
  expected: {
    workloadHours: 60,
    assessments: [
      { label: "P1", aliases: ["p1", "prova 1"], kind: "exam", date: "2026-10-16", weight: 0.4, page: 2 },
      { label: "P2", aliases: ["p2", "prova 2"], kind: "exam", date: "2026-12-11", weight: 0.6, page: 2 },
    ],
    forbidden: [],
    literals: [
      { field: "absenceLimit", label: "limite de faltas", mustContain: ["75%"], page: 1 },
      { field: "gradingRule", label: "regra de média", mustContain: ["0,6 x p2"], page: 2 },
    ],
    notes: [
      { field: "absenceLimit", label: "limite em horas (15 horas) junto do limite", contains: "15 horas" },
    ],
  },
};

// 4. A weekly timetable as an image, like a print of the school system, in
// capitals and without accents. Two courses the term has and a new one.
const WEEKDAYS = ["SEG", "TER", "QUA", "QUI", "SEX"];

export const SCHEDULE_SLOTS: ExpectedSlot[] = [
  { course: "CALCULO I", weekday: 1, startTime: "08:00", endTime: "10:00", location: "SALA 12", existing: true },
  { course: "CALCULO I", weekday: 3, startTime: "08:00", endTime: "10:00", location: "SALA 12", existing: true },
  { course: "ALGORITMOS E PROGRAMACAO", weekday: 1, startTime: "10:00", endTime: "12:00", location: "LAB 3", existing: true },
  { course: "ALGORITMOS E PROGRAMACAO", weekday: 4, startTime: "10:00", endTime: "12:00", location: "LAB 3", existing: true },
  { course: "FISICA EXPERIMENTAL", weekday: 2, startTime: "14:00", endTime: "17:20", location: "LAB 5", existing: false },
];

// Words of a course name in lines of at most `max` characters.
function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && `${last} ${word}`.length <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export function scheduleImage(slots: ExpectedSlot[] = SCHEDULE_SLOTS): AiFile {
  const scale = 3;
  const lineHeight = (GLYPH_HEIGHT + 3) * scale;
  const margin = 24;
  const timeWidth = 240;
  const dayWidth = 250;
  const headerHeight = 50;
  const rowHeight = 4 * lineHeight + 16;
  const rows = [...new Set(slots.map((slot) => `${slot.startTime}-${slot.endTime}`))].sort();
  const top = 90;
  const width = margin * 2 + timeWidth + dayWidth * WEEKDAYS.length;
  const height = top + headerHeight + rowHeight * rows.length + margin;
  const canvas = new GrayCanvas(width, height);

  canvas.text(margin, 24, "HORARIO DE AULAS - 2026/2 - DOCUMENTO SINTETICO", scale);
  // Header row and lines of the grid.
  canvas.fill(margin, top, width - margin * 2, headerHeight, 225);
  WEEKDAYS.forEach((day, index) => {
    const left = margin + timeWidth + index * dayWidth;
    canvas.text(left + (dayWidth - textWidth(day, scale)) / 2, top + 14, day, scale);
  });
  canvas.text(margin + 16, top + 14, "HORARIO", scale);
  const gridBottom = top + headerHeight + rowHeight * rows.length;
  for (let index = 0; index <= rows.length; index++) {
    const y = index === 0 ? top : top + headerHeight + (index - 1) * rowHeight;
    canvas.fill(margin, y, width - margin * 2, 2, 120);
  }
  canvas.fill(margin, gridBottom, width - margin * 2, 2, 120);
  for (let index = 0; index <= WEEKDAYS.length + 1; index++) {
    const x = index === 0 ? margin : margin + timeWidth + (index - 1) * dayWidth;
    canvas.fill(x, top, 2, gridBottom - top, 120);
  }

  rows.forEach((row, rowIndex) => {
    const y = top + headerHeight + rowIndex * rowHeight + 12;
    canvas.text(margin + 16, y, row, scale);
    for (const slot of slots.filter((s) => `${s.startTime}-${s.endTime}` === row)) {
      const left = margin + timeWidth + (slot.weekday - 1) * dayWidth + 14;
      const lines = [...wrap(slot.course, 12), slot.location];
      lines.forEach((line, lineIndex) => canvas.text(left, y + lineIndex * lineHeight, line, scale, lineIndex === lines.length - 1 ? 90 : 0));
    }
  });
  return { bytes: canvas.png(), mimeType: "image/png" };
}

const weeklySchedule: ScheduleCase = {
  id: "horario-semanal",
  title: "Imagem do horário semanal",
  flow: "schedule",
  courseNames: ["Cálculo I", "Algoritmos e Programação"],
  file: () => scheduleImage(),
  expected: { slots: SCHEDULE_SLOTS },
};

export const MEASURE_CASES: MeasureCase[] = [nestedWeights, noDates, workload, weeklySchedule];

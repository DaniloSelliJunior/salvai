import { LITERAL_TEXT_MAX, type SyllabusResponse } from "@/ai/syllabus";
import { DRAFT_SCHEMA_VERSION, type DraftFlag, brDate, percentText } from "./draft-flag";
import type { TermPeriod } from "./generate-lessons";
import { nameKey } from "./name-key";
import type { AssessmentKind } from "./schemas";
import { parseDateText, parseWeightText, parseWorkloadText } from "./transcribed-values";

// "Ler plano" draft: exams and assignments with ISO dates and weights as
// fractions, only when the text is unambiguous; [!] set by the code. A date
// outside the term keeps its value and gets [!] (section 7.3).

export type SyllabusDraftAssessment = {
  name: string;
  kind: AssessmentKind; // "exam" when the AI did not say (with [!])
  date: string | null; // ISO
  dateText: string | null; // as read
  weight: number | null; // fraction, 0.3 = 30%
  weightText: string | null; // as read
  page: number | null;
  flags: DraftFlag[];
};

export type SyllabusDraft = {
  schemaVersion: typeof DRAFT_SCHEMA_VERSION;
  flow: "syllabus";
  response: SyllabusResponse;
  courseId: string | null;
  courseFlags: DraftFlag[];
  assessments: SyllabusDraftAssessment[];
  listFlags: DraftFlag[]; // weights that do not add up to 100%
  // Kept for stage 3 as copied text with the page (section 8).
  gradingRule: LiteralText | null;
  absenceLimit: LiteralText | null;
  // Stage 3, step 2. Missing in a draft saved before it.
  workload?: WorkloadDraft;
  // The course chosen in the review. Only in a confirmed reading.
  confirmedCourseId?: string;
};

// The workload as read and in whole hours; both null when the plan has none.
// `page` is missing in a draft saved before the review showed it.
export type WorkloadDraft = { text: string | null; hours: number | null; page?: number | null; flags: DraftFlag[] };

function readWorkload(text: string | null, page: number | null): WorkloadDraft {
  if (text === null) return { text, hours: null, page: null, flags: [] };
  const reading = parseWorkloadText(text);
  if (reading.kind === "workload") return { text, hours: reading.hours, page, flags: [] };
  return {
    text,
    hours: null,
    page,
    flags: [{ code: "workload_unrecognized", message: `Carga horária não reconhecida: "${text}". Preencha à mão, em horas.` }],
  };
}

// At most LITERAL_TEXT_MAX characters; a longer text is cut, with [!].
export type LiteralText = { text: string; page: number | null; flags: DraftFlag[] };

function literal(read: SyllabusResponse["gradingRule"]): LiteralText | null {
  if (read === null) return null;
  if (read.text.length <= LITERAL_TEXT_MAX) return { text: read.text, page: read.page, flags: [] };
  return {
    text: read.text.slice(0, LITERAL_TEXT_MAX),
    page: read.page,
    flags: [
      {
        code: "text_truncated",
        message: `Texto cortado: o plano tem ${read.text.length} caracteres aqui, e só os primeiros ${LITERAL_TEXT_MAX} foram guardados. Confira no arquivo.`,
      },
    ],
  };
}

export type SyllabusDraftContext = {
  term: TermPeriod;
  courses: { id: string; name: string }[];
  materialCourseId: string | null; // the course the file was sent to, if any
};

// What was read of one assessment ("as written"), turned into data with its
// [!]. Also used by the review screen (stage 2, step 10) after a correction,
// so the rule lives in one place.
export type AssessmentReading = {
  name: string;
  kind: AssessmentKind | null;
  dateText: string | null;
  weightText: string | null;
  page: number | null;
};

export function readAssessment(read: AssessmentReading, term: TermPeriod): SyllabusDraftAssessment {
  const period = `${brDate(term.startDate)} a ${brDate(term.endDate)}`;
  const flags: DraftFlag[] = [];

  let date: string | null = null;
  if (read.dateText === null) {
    flags.push({ code: "date_missing", message: "Sem data no plano." });
  } else {
    const reading = parseDateText(read.dateText, term);
    if (reading.kind === "unrecognized") {
      flags.push({ code: "date_unrecognized", message: `Data não reconhecida: "${read.dateText}". Preencha à mão.` });
    } else {
      date = reading.date;
      if (reading.outsideTerm)
        flags.push({
          code: "date_outside_term",
          message: `A data ${brDate(date)} está fora do semestre (${period}).`,
        });
    }
  }

  let weight: number | null = null;
  if (read.weightText === null) {
    flags.push({ code: "weight_missing", message: "Sem peso no plano." });
  } else {
    const reading = parseWeightText(read.weightText);
    if (reading.kind === "weight") weight = reading.fraction;
    else if (reading.kind === "invalid")
      flags.push({
        code: "weight_invalid",
        message: `Peso inválido: "${read.weightText}" (precisa ser maior que 0% e no máximo 100%).`,
      });
    else
      flags.push({
        code: "weight_unrecognized",
        message: `Peso não reconhecido: "${read.weightText}". Preencha à mão.`,
      });
  }

  if (read.kind === null)
    flags.push({ code: "kind_missing", message: "A IA não disse se é prova ou trabalho; ficou como prova." });

  return {
    name: read.name,
    kind: read.kind ?? "exam",
    date,
    dateText: read.dateText,
    weight,
    weightText: read.weightText,
    page: read.page,
    flags,
  };
}

// The sum of the weights, when it is not 100% (with how many have none).
// Not blocking: a plan may give the weights elsewhere.
export function weightsSumFlag(items: { weight: number | null }[]): DraftFlag | null {
  const weights = items.flatMap((item) => (item.weight === null ? [] : [item.weight]));
  if (weights.length === 0) return null;
  const sum = weights.reduce((total, weight) => total + weight, 0);
  if (Math.round(sum * 10_000) === 10_000) return null;
  const missing = items.length - weights.length;
  return {
    code: "weights_sum",
    message:
      `Os pesos somam ${percentText(sum)}%, não 100%.` +
      (missing > 0 ? ` ${missing === 1 ? "Uma avaliação está" : `${missing} avaliações estão`} sem peso.` : ""),
  };
}

export function buildSyllabusDraft(response: SyllabusResponse, context: SyllabusDraftContext): SyllabusDraft {
  const { term } = context;
  const assessments = response.assessments.map((read) => readAssessment(read, term));

  // Same name_key twice in the plan: the database would refuse the second.
  const counts = new Map<string, number>();
  for (const item of assessments) counts.set(nameKey(item.name), (counts.get(nameKey(item.name)) ?? 0) + 1);
  for (const item of assessments) {
    if ((counts.get(nameKey(item.name)) ?? 0) > 1)
      item.flags.push({ code: "duplicate_name", message: `Há outra avaliação chamada "${item.name}" neste plano.` });
  }

  const sumFlag = weightsSumFlag(assessments);
  const listFlags: DraftFlag[] = sumFlag ? [sumFlag] : [];

  const { courseId, courseFlags } = linkCourse(response.courseName, context);
  return {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    flow: "syllabus",
    response,
    courseId,
    courseFlags,
    assessments,
    listFlags,
    gradingRule: literal(response.gradingRule),
    absenceLimit: literal(response.absenceLimit),
    workload: readWorkload(response.workloadText, response.workloadPage),
  };
}

// A file sent to a course belongs to that course; a different name in the
// plan only gets [!]. A file sent to the term is linked by name_key.
function linkCourse(courseName: string | null, context: SyllabusDraftContext) {
  const courseFlags: DraftFlag[] = [];
  if (context.materialCourseId) {
    const course = context.courses.find((c) => c.id === context.materialCourseId);
    if (course && courseName !== null && nameKey(courseName) !== nameKey(course.name))
      courseFlags.push({
        code: "course_mismatch",
        message: `O plano parece ser de "${courseName}", não de "${course.name}".`,
      });
    return { courseId: context.materialCourseId, courseFlags };
  }
  const match = courseName === null ? undefined : context.courses.find((c) => nameKey(c.name) === nameKey(courseName));
  if (!match)
    courseFlags.push({
      code: "course_unmatched",
      message:
        courseName === null
          ? "A IA não achou o nome da disciplina. Escolha a disciplina."
          : `Nenhuma disciplina do semestre se chama "${courseName}". Escolha a disciplina.`,
    });
  return { courseId: match?.id ?? null, courseFlags };
}

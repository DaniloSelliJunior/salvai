import { z } from "zod";
import { COMMON_RULES } from "./instructions";
import { type AiFile, type AiProvider, type AiRequest, callAi } from "./provider";
import { type ParsedResponse, parseAiResponse, responseJsonSchema } from "./response";

// "Ler plano": what the model returns for a syllabus (plano de ensino).
// Dates and weights come as the text written in the file; the code turns them
// into ISO dates and fractions only when that is unambiguous, and marks [!]
// otherwise (src/domain/syllabus-draft.ts).
//
// The workload also comes as written and becomes hours in the draft (stage 3).
//
// Stage 2 saves only exams and assignments. The grading rule and the absence
// limit are kept as literal text in the draft for stage 3. Topics are not read
// now: no screen uses them, and a longer answer raises the chance of a cut
// JSON losing the whole read. Stage 4 reads the syllabus again for topics.

// The draft keeps up to LITERAL_TEXT_MAX characters of the grading rule and
// of the absence limit (cut with [!], src/domain/syllabus-draft.ts). The
// answer may bring up to LITERAL_RESPONSE_MAX: a long rule must not throw the
// whole read away as out of format.
export const LITERAL_TEXT_MAX = 1500;
export const LITERAL_RESPONSE_MAX = 6000;

const optionalText = (max: number) => z.string().trim().max(max).nullable().default(null);
const page = z.number().int().min(1).nullable().default(null);

const literalSchema = z
  .object({
    text: z.string().trim().min(1).max(LITERAL_RESPONSE_MAX),
    page,
  })
  .nullable()
  .default(null);

export const syllabusAssessmentResponseSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["exam", "assignment"]).nullable().default(null),
  dateText: optionalText(60), // "02/10", "02/10/2026", "semana 5"
  weightText: optionalText(60), // "30%", "0,3", "peso 3"
  page,
});

// Fields not in the schema are dropped by z.object (it strips unknown keys).
export const syllabusResponseSchema = z.object({
  courseName: optionalText(120),
  professor: optionalText(120),
  workloadText: optionalText(60), // "60 h", "60 horas-aula", "4 créditos"
  workloadPage: page,
  assessments: z.array(syllabusAssessmentResponseSchema).max(40),
  gradingRule: literalSchema,
  absenceLimit: literalSchema,
});

export type SyllabusResponse = z.infer<typeof syllabusResponseSchema>;
export type SyllabusAssessmentResponse = z.infer<typeof syllabusAssessmentResponseSchema>;

export function syllabusInstructions(): string {
  return `Você lê o plano de ensino de uma disciplina de um estudante brasileiro e transcreve as avaliações.

- courseName e professor: nome da disciplina e do professor, como aparecem no plano.
- workloadText: a carga horária total da disciplina, só o valor com a unidade, como está escrito: "60 h", "60 horas-aula", "4 créditos". Não converta, não some e não calcule (nem a partir das aulas por semana ou do limite de faltas); se não está escrita, null.
- workloadPage: página do PDF em que a carga horária está escrita.
- assessments: cada prova ou trabalho avaliado, um item:
  - Etapas, sprints, entregas parciais ou partes de um mesmo trabalho NÃO são avaliações separadas: liste só o trabalho (por exemplo, "Projeto integrador"). Os pesos das etapas ficam apenas no texto de gradingRule.
  - name: nome como está no plano ("P1", "Trabalho final").
  - kind: "exam" para prova, "assignment" para trabalho, lista ou projeto; null se não der para saber.
  - dateText: a data exatamente como está escrita ("02/10", "02/10/2026", "semana 5"). Não complete o ano nem converta.
  - weightText: só o valor do peso, sem palavras, como está escrito: "30%", "0,3", "40%". Se o plano diz "peso 40% da média final", devolva "40%". Não converta, não calcule e não deduza; se o peso não está escrito, null.
  - page: página do PDF.
- gradingRule: o trecho que explica como a média é calculada, copiado (no máximo ${LITERAL_TEXT_MAX} caracteres), com a página.
- absenceLimit: o trecho sobre frequência mínima ou limite de faltas, copiado (no máximo ${LITERAL_TEXT_MAX} caracteres), com a página.

${COMMON_RULES}`;
}

export function requestSyllabus(
  provider: AiProvider,
  input: { file: AiFile; timeoutMs?: number; onAttempt?: AiRequest["onAttempt"] },
): Promise<string> {
  return callAi(
    provider,
    {
      instructions: syllabusInstructions(),
      file: input.file,
      onAttempt: input.onAttempt,
      responseSchema: responseJsonSchema(syllabusResponseSchema),
    },
    input.timeoutMs,
  );
}

export function parseSyllabusResponse(text: string): ParsedResponse<SyllabusResponse> {
  return parseAiResponse(syllabusResponseSchema, text);
}

import { z } from "zod";
import { gradingRuleResponseSchema, ruleFieldInstructions } from "./grading-rule";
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
// The grading rule comes twice in the same answer: as literal text, which is
// always kept, and as parts (`rule`), the same format of "Propor regra com IA"
// (grading-rule.ts), with the assessments of each part. The absence limit is
// only literal text. Topics are not read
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
  // A rule out of format must not lose the assessments: it becomes null, and
  // parseSyllabusResponse() says which fields failed.
  rule: gradingRuleResponseSchema.nullable().catch(null),
  contradictions: z.array(z.string().trim().min(1).max(300)).max(10).catch([]),
  absenceLimit: literalSchema,
});

export type SyllabusResponse = z.infer<typeof syllabusResponseSchema>;
export type SyllabusAssessmentResponse = z.infer<typeof syllabusAssessmentResponseSchema>;

// Made up, each in a different way of writing, some badly on purpose. None is
// a case of `ai:measure`: the measurement must not find its own answers here.
const RULE_EXAMPLES = `1. assessments: Prova A, Prova B, Seminário 1, Seminário 2. Texto: "NF = 0,7*MA + 0,3*MS, onde MA é a média das provas e MS a média aritmética dos seminários."
   components: MA (weightText "0,7", aggregationText null, items Prova A e Prova B) e MS (weightText "0,3", aggregationText "simple", items Seminário 1 e Seminário 2).
2. assessments: 1ª prova, 2ª prova, Exercício 1, Exercício 2, Exercício 3. Texto: "as prova vale 6 e os exercicio 4 , a pior nota de exercicio nao conta. passa c/ 5"
   components: provas (weightText "6", items 1ª prova e 2ª prova) e exercicio (weightText "4", dropLowestText "a pior nota de exercicio nao conta", items Exercício 1, Exercício 2 e Exercício 3); passingText "5".
3. assessments: Teste, Projeto. Texto: "Distribuição: Teste 45 pts; Projeto 55 pts. Aprovação: 60 pts."
   components: Teste (weightText "45 pts", items Teste) e Projeto (weightText "55 pts", items Projeto); passingText "60 pts".
4. assessments: AV1, AV2, AVS. Texto: "Média = (AV1 + 2 x AV2) / 3. Quem faltar a uma AV faz a AVS, com atestado."
   components: AV1 (weightText "1", items AV1) e AV2 (weightText "2", items AV2); substitute: assessmentName "AVS", appliesTo "missed", requiresDocument true, componentNames AV1 e AV2.
5. assessments: Prova, Relatório. Texto: "A nota final será a menor entre a nota da prova e a do relatório."
   components vazia; unsupportedReason "A nota final é a menor entre duas notas, e não uma média com pesos."
6. assessments: Atividade 1, Atividade 2. Texto: "A média considera as atividades, com pesos combinados em aula."
   components: atividades (weightText null, aggregationText null, items Atividade 1 e Atividade 2); notes "O plano não diz os pesos."`;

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
- rule: a mesma regra, em partes; null se o plano não explica como a média é calculada. Os campos estão descritos abaixo, em "A regra em partes".
- contradictions: onde o plano se contradiz sobre as avaliações ou a média, uma frase curta para cada ("A avaliação fala em 3 provas, e o cronograma traz 2."); lista vazia se não há. Não escolha um dos lados: o campo que depende disso vai como null.
- absenceLimit: o trecho sobre frequência mínima ou limite de faltas, copiado (no máximo ${LITERAL_TEXT_MAX} caracteres), com a página.

A regra em partes (campos de rule):
${ruleFieldInstructions("plan")}

Só em rule você interpreta o sentido do texto, mesmo mal escrito: o que cada sigla quer dizer ("MP" pode ser a média das provas), o que são "as provas" e "os trabalhos", e quais avaliações entram em cada parte. Cada faculdade escreve de um jeito: não espere palavras fixas. Interpretar não é chutar: se o plano não deixa entender, o campo vai como null. Os números continuam copiados, sem conta.

Exemplos inventados (só os campos que importam em cada um):
${RULE_EXAMPLES}

${COMMON_RULES}`;
}

export function requestSyllabus(
  provider: AiProvider,
  input: { file: AiFile; timeoutMs?: number; onAttempt?: AiRequest["onAttempt"]; cancelled?: AbortSignal },
): Promise<string> {
  return callAi(
    provider,
    {
      instructions: syllabusInstructions(),
      file: input.file,
      onAttempt: input.onAttempt,
      cancelled: input.cancelled,
      responseSchema: responseJsonSchema(syllabusResponseSchema),
    },
    input.timeoutMs,
  );
}

// `ruleLogText`: a rule came, but out of format, so the reading goes on
// without it. Only the fields that failed, for the terminal (response.ts).
export function parseSyllabusResponse(text: string): ParsedResponse<SyllabusResponse> & { ruleLogText?: string } {
  const parsed = parseAiResponse(syllabusResponseSchema, text);
  if (!parsed.ok || parsed.data.rule !== null) return parsed;
  const { rule } = JSON.parse(text) as { rule?: unknown };
  if (rule === undefined || rule === null) return parsed;
  const failed = parseAiResponse(gradingRuleResponseSchema, JSON.stringify(rule));
  return failed.ok ? parsed : { ...parsed, ruleLogText: failed.logText };
}

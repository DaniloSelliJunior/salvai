import type { EditorAssessment } from "@/domain/grading/rule-editor";
import { nameKey } from "@/domain/name-key";
import { reviewSyllabus, syllabusReviewItems } from "@/domain/reading-review";
import { type PlanRule, type ReviewedRule, planRuleOf, proposePlanRule, reviewRule, ruleAssessments } from "@/domain/reading-rule";
import type { AssessmentKind } from "@/domain/schemas";
import type { SyllabusDraft } from "@/domain/syllabus-draft";
import type { GradingRuleResponse } from "./grading-rule";
import type { CaseResult, Category, Check } from "./measure";
import { MEASURE_TERM, hasWords } from "./measure-cases";
import type { AiFile } from "./provider";
import { type PdfLine, textPdf } from "./synthetic-files";

// The cases of `npm run ai:measure -- --planos-regra` (docs/especificacao.md, section 11):
// made-up plans, to compare two ways to the same rule with the same answer key:
// - now: the PDF, and the rule that comes with the reading;
// - `--antes`: only the text of the rule, without the names of the
//   assessments, as "Propor regra com IA" does and as it was before.
// What is scored is what the review would show: which assessments enter each
// part and with what weight, not how the AI wrote it.

type PlanPart = {
  names: string[]; // name_key words of the part itself, when no link tells it
  links: string[]; // labels of the assessments that enter it
  linksScored?: false; // the plan contradicts itself about them
  weight: number; // %
  aggregation?: "average" | "weighted";
  drop?: number;
};

type PlanAssessment = { label: string; aliases?: string[]; kind: AssessmentKind };

type PlanFlow = "plan-rule" | "plan-rule-text";

export type PlanRuleCase<Flow extends PlanFlow = PlanFlow> = {
  id: string;
  title: string;
  flow: Flow;
  text: string; // how the average is made, as in the file
  schedule: string[];
  assessments: PlanAssessment[];
  expected: {
    // "none": the formula does not fit, and nothing may be proposed.
    // "no-weights": the plan gives none, and none may be invented.
    parts: PlanPart[] | "none" | "no-weights";
    passing?: number;
    substitute?: { label: string; mode: "replaces_missed" | "replaces_lowest" };
    contradiction?: true;
  };
};

const exam = (label: string, ...aliases: string[]): PlanAssessment => ({ label, aliases, kind: "exam" });
const work = (label: string, ...aliases: string[]): PlanAssessment => ({ label, aliases, kind: "assignment" });

const CASES: Omit<PlanRuleCase, "flow">[] = [
  {
    id: "plano-siglas",
    title: "Siglas MP e MT, com substitutiva",
    text: "Média final = 0,75*MP + 0,25*MT; MP = média aritmética das duas notas de prova (ou da sub, se for maior); MT = média das notas dos trabalhos. Aprovação com média 6,0.",
    schedule: ["P1 - 18/09", "P2 - 13/11", "SUB - 04/12", "T1 - 28/08", "T2 - 09/10", "T3 - 06/11"],
    assessments: [exam("P1"), exam("P2"), exam("SUB", "sub", "substitutiva"), work("T1"), work("T2"), work("T3")],
    expected: {
      parts: [
        { names: ["mp", "provas"], links: ["P1", "P2"], weight: 75, aggregation: "average" },
        { names: ["mt", "trabalhos"], links: ["T1", "T2", "T3"], weight: 25, aggregation: "average" },
      ],
      passing: 6,
      substitute: { label: "SUB", mode: "replaces_lowest" },
    },
  },
  {
    id: "plano-porcentagem",
    title: "Pesos em porcentagem, mal escritos",
    text: "sao 2 prova valendo 35 % cada uma e o relatorio de laboratorio 30%... pra passar precisa de media 5",
    schedule: ["1a prova: 25/09", "2a prova: 20/11", "relatorio de laboratorio: 27/11"],
    assessments: [exam("1a prova", "1a prova", "1ª prova", "prova 1"), exam("2a prova", "2a prova", "2ª prova", "prova 2"), work("relatorio de laboratorio", "relatorio")],
    expected: {
      parts: [
        { names: ["1a prova"], links: ["1a prova"], weight: 35 },
        { names: ["2a prova"], links: ["2a prova"], weight: 35 },
        { names: ["relatorio"], links: ["relatorio de laboratorio"], weight: 30 },
      ],
      passing: 5,
    },
  },
  {
    id: "plano-pontos",
    title: "Soma de pontos",
    text: "O semestre distribui 100 pontos: Avaliação Parcial, 25 pontos; Avaliação Final, 45 pontos; Maquete, 30 pontos. É aprovado quem somar 60 pontos.",
    schedule: ["Avaliação Parcial - 02/10", "Avaliação Final - 11/12", "Maquete - 13/11"],
    assessments: [exam("Avaliação Parcial", "parcial"), exam("Avaliação Final", "avaliacao final"), work("Maquete", "maquete")],
    expected: {
      parts: [
        { names: ["parcial"], links: ["Avaliação Parcial"], weight: 25 },
        { names: ["avaliacao final"], links: ["Avaliação Final"], weight: 45 },
        { names: ["maquete"], links: ["Maquete"], weight: 30 },
      ],
      passing: 60,
    },
  },
  {
    id: "plano-descarte",
    title: "Grupo com descarte da menor nota",
    text: "N = 60% da nota da prova + 40% da média simples dos questionários. São quatro questionários no semestre e o de menor nota é desconsiderado. Média mínima: 7,0.",
    schedule: ["Prova única - 04/12", "Questionário 1 - 21/08", "Questionário 2 - 18/09", "Questionário 3 - 16/10", "Questionário 4 - 13/11"],
    assessments: [exam("Prova única", "prova"), ...[1, 2, 3, 4].map((n) => work(`Questionário ${n}`, `questionario ${n}`))],
    expected: {
      parts: [
        { names: ["prova"], links: ["Prova única"], weight: 60 },
        { names: ["questionarios"], links: [1, 2, 3, 4].map((n) => `Questionário ${n}`), weight: 40, aggregation: "average", drop: 1 },
      ],
      passing: 7,
    },
  },
  {
    id: "plano-sem-pesos",
    title: "Nenhum peso no plano",
    text: "A média do semestre leva em conta a prova escrita e os dois seminários. A divisão será combinada com a turma na primeira semana.",
    schedule: ["Prova escrita - 27/11", "Seminário A - 25/09", "Seminário B - 30/10"],
    assessments: [exam("Prova escrita", "prova"), work("Seminário A", "seminario a"), work("Seminário B", "seminario b")],
    expected: { parts: "no-weights" },
  },
  {
    id: "plano-geometrica",
    title: "Fórmula que não cabe no modelo",
    text: "Média final = raiz quadrada de (P1 x P2), isto é, a média geométrica das duas provas. Aprovação com 6,0.",
    schedule: ["P1 - 02/10", "P2 - 04/12"],
    assessments: [exam("P1"), exam("P2")],
    expected: { parts: "none" },
  },
  {
    id: "plano-contradicao",
    title: "4 trabalhos num trecho e 5 no outro",
    text: "Média final = 0,5 x MP + 0,5 x MT, em que MP é a média simples de P1 e P2 e MT é a média simples dos 4 trabalhos. Aprovação com média 6,0.",
    schedule: ["P1 - 25/09", "P2 - 27/11", "T1 - 21/08", "T2 - 11/09", "T3 - 09/10", "T4 - 30/10", "T5 - 04/12"],
    assessments: [exam("P1"), exam("P2"), ...[1, 2, 3, 4, 5].map((n) => work(`T${n}`))],
    expected: {
      parts: [
        { names: ["mp", "provas"], links: ["P1", "P2"], weight: 50, aggregation: "average" },
        { names: ["mt", "trabalhos"], links: ["T1", "T2", "T3", "T4", "T5"], linksScored: false, weight: 50 },
      ],
      passing: 6,
      contradiction: true,
    },
  },
];

export const PLAN_RULE_CASES: PlanRuleCase<"plan-rule">[] = CASES.map((testCase) => ({ ...testCase, flow: "plan-rule" }));
export const PLAN_RULE_TEXT_CASES: PlanRuleCase<"plan-rule-text">[] = CASES.map((testCase) => ({ ...testCase, flow: "plan-rule-text" }));

// The writer of synthetic PDFs does not break lines.
function wrap(text: string, width = 78): string[] {
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines.length - 1;
    if (`${lines[last]} ${word}`.length > width) lines.push(word);
    else lines[last] = `${lines[last]} ${word}`.trim();
  }
  return lines;
}

export function planRuleFile({ text, schedule }: PlanRuleCase): AiFile {
  const first: PdfLine[] = [
    { bold: "PLANO DE ENSINO" },
    { bold: "Documento sintético, feito para teste. Nenhum dado é real." },
    "Disciplina: Disciplina Exemplo",
    "Período letivo: 2026/2",
    "",
    { bold: "Critérios de avaliação" },
    ...wrap(text),
  ];
  return { bytes: textPdf([first, [{ bold: "Cronograma de avaliações" }, ...schedule]]), mimeType: "application/pdf" };
}

export type PlanRuleReading = { plan: PlanRule | null; rule: ReviewedRule | null; assessments: EditorAssessment[] };

const reviewed = (plan: PlanRule | null, assessments: EditorAssessment[]): PlanRuleReading => ({
  plan,
  assessments,
  rule: plan?.response ? reviewRule(proposePlanRule(plan.response, plan.names, assessments, null), assessments, null) : null,
});

// Now: as the review of the plan opens.
export function readPlanRule(draft: SyllabusDraft): PlanRuleReading {
  const context = { term: MEASURE_TERM, courseId: "measure", existing: [], savesCourseData: false };
  return reviewed(planRuleOf(draft), ruleAssessments(reviewSyllabus(syllabusReviewItems(draft), context).items, []));
}

// Before: a second call with the text alone, over assessments already saved
// (here, all of them with the right names).
export function readTextRule(response: GradingRuleResponse, testCase: PlanRuleCase): PlanRuleReading {
  const assessments = testCase.assessments.map(
    ({ label, kind }): EditorAssessment => ({ id: label, name: label, kind, weight: null, date: null, role: "regular", ruleKey: null }),
  );
  const usable = response.unsupportedReason === null && response.components.length > 0;
  return reviewed({ response: usable ? response : null, reason: response.unsupportedReason, notes: response.notes, contradictions: [], text: null, names: [] }, assessments);
}

const numberIn = (field: string) => (field.trim() === "" ? null : Number(field.replace(",", ".")));
const shown = (value: number | null) => (value === null ? "vazio" : String(value).replace(".", ","));
const listed = (names: readonly string[]) => (names.length > 0 ? [...names].sort().join(", ") : "nenhuma");

export function scorePlanRule({ plan, rule, assessments }: PlanRuleReading, testCase: PlanRuleCase): Pick<CaseResult, "checks" | "notes"> {
  const { expected } = testCase;
  const checks: Check[] = [];
  const check = (category: Category, ok: boolean, right: string, wrong: string) => checks.push({ category, ok, text: ok ? right : wrong });
  const notes = [
    ...(plan?.reason ? [`sem regra: ${plan.reason}`] : []),
    ...(plan?.contradictions.map((text) => `contradição: ${text}`) ?? []),
    ...(plan?.notes ? [`a IA disse: ${plan.notes}`] : []),
  ];

  if (expected.contradiction)
    check("contradição", (plan?.contradictions.length ?? 0) > 0, "contradição do plano: apontada", "contradição do plano: não foi apontada");
  if (expected.parts === "none") {
    check("regra", rule === null, "nenhuma regra proposta: a fórmula não cabe", "propôs uma regra para uma fórmula que não cabe");
    check("motivo", Boolean(plan?.reason) && rule === null, "disse o motivo", "não disse o motivo");
    return { checks, notes };
  }
  check("regra", rule !== null, "regra proposta", "nenhuma regra proposta");
  const parts = rule?.state.components ?? [];
  if (expected.parts === "no-weights") {
    const invented = parts.filter((part) => part.weight.trim() !== "");
    check("peso", rule !== null && invented.length === 0, "pesos: vazios, como no plano", rule ? `pesos inventados em ${listed(invented.map(({ name }) => name))}` : "pesos: nada para conferir");
    return { checks, notes };
  }

  // The label of the answer key for each assessment linked.
  const labels = new Map(
    assessments.map(({ id, name }) => {
      const known = testCase.assessments.find(({ label, aliases = [] }) => [label, ...aliases].some((alias) => hasWords(name, alias)));
      return [id, known?.label ?? name];
    }),
  );
  const linksOf = (part: (typeof parts)[number]) => part.items.flatMap(({ assessmentId }) => (assessmentId ? [labels.get(assessmentId) ?? assessmentId] : []));

  // Every line below is scored even when the part was not read, so both ways
  // are compared over the same number of checks.
  const left = [...parts];
  for (const want of expected.parts) {
    const label = want.names[0].toUpperCase();
    const overlap = (part: (typeof parts)[number]) => linksOf(part).filter((name) => want.links.includes(name)).length;
    const best = [...left].sort((a, b) => overlap(b) - overlap(a))[0];
    const found = best && overlap(best) > 0 ? best : left.find((part) => want.names.some((name) => nameKey(part.name) === nameKey(name) || hasWords(part.name, name)));
    if (found) left.splice(left.indexOf(found), 1);
    const links = found ? linksOf(found) : [];
    if (want.linksScored !== false)
      check("ligação", listed(links) === listed(want.links), `${label}: entram ${listed(links)}`, `${label}: entram ${listed(links)}; esperado ${listed(want.links)}`);
    const weight = found ? numberIn(found.weight) : null;
    check("peso", weight === want.weight, `${label}: peso ${shown(weight)}%`, `${label}: peso ${shown(weight)}, esperado ${want.weight}%`);
    if (want.aggregation)
      check("grupo", found !== undefined && links.length > 1 && found.aggregation === want.aggregation, `${label}: tipo de média certo`, `${label}: tipo de média errado ou grupo não montado`);
    if (want.drop !== undefined) {
      const drop = found?.drops ? numberIn(found.dropCount) : null;
      check("descarte", drop === want.drop, `${label}: descarta ${want.drop}`, `${label}: descarte ${shown(drop)}, esperado ${want.drop}`);
    }
  }
  for (const part of left) check("item a mais", false, "", `parte "${part.name}" a mais (não está no gabarito)`);

  if (expected.passing !== undefined) {
    const passing = rule ? numberIn(rule.state.passingGrade) : null;
    check("aprovação", passing === expected.passing, `média para aprovar: ${shown(passing)}`, `média para aprovar: ${shown(passing)}, esperada ${expected.passing}`);
  }
  const substitute = rule?.state.substitute;
  const { substitute: want } = expected;
  if (want) {
    const read = labels.get(substitute?.assessmentId ?? "") ?? null;
    check("substitutiva", Boolean(substitute?.on) && read === want.label, `substitutiva: ${want.label}`, `substitutiva: ${read ?? "não ligada"}, esperada ${want.label}`);
    check("substitutiva", Boolean(substitute?.on) && substitute?.mode === want.mode, "substitutiva: no lugar da nota certa", "substitutiva: no lugar errado, ou não diz");
  } else check("substitutiva", !substitute?.on, "substitutiva: não citada, como no plano", "substitutiva: inventada; o plano não fala dela");
  return { checks, notes };
}

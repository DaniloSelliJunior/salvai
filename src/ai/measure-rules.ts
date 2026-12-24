import type { EditorState } from "@/domain/grading/rule-editor";
import { proposalToEditor } from "@/domain/grading/rule-proposal";
import { nameKey } from "@/domain/name-key";
import type { GradingRuleResponse } from "./grading-rule";
import type { CaseResult, Category, Check } from "./measure";

// The cases of `npm run ai:measure -- --regras` (docs/especificacao.md, section 11):
// made-up texts of a grading rule, with the answer key next to each one. Only
// text goes to the AI, as in "Propor regra com IA". Kept behind the option so
// the usual ai:measure does not spend more calls of the day.
//
// null in the answer key = the text does not say it, so any value is invented.

type ExpectedComponent = {
  name: string; // as in the text: the app links only identical names
  weight: number | null; // %
  minimum?: number;
  drop?: number; // how many of the lowest grades leave
  aggregation?: "simple" | "weighted";
  items?: { name: string; weight: number | null }[];
};

export type RuleCase = {
  id: string;
  title: string;
  flow: "rule";
  text: string;
  expected: {
    scale: number | null;
    passing: number | null;
    components: ExpectedComponent[];
    substitute: { appliesTo: "missed" | "lowest" | "either" | null; requiresDocument: boolean | null; components: string[] } | null;
    recovery: { from: number | null; to: number | null; result: number | null; requiresAttendance: boolean | null } | null;
  };
};

export const RULE_CASES: RuleCase[] = [
  {
    id: "regra-ponderada",
    title: "Média ponderada de três componentes",
    flow: "rule",
    text: "As notas vão de 0 a 10. Média final = 30% da P1 + 30% da P2 + 40% do Trabalho. Será aprovado o estudante com média final igual ou superior a 6,0.",
    expected: {
      scale: 10,
      passing: 6,
      components: [
        { name: "P1", weight: 30 },
        { name: "P2", weight: 30 },
        { name: "Trabalho", weight: 40 },
      ],
      substitute: null,
      recovery: null,
    },
  },
  {
    id: "regra-grupo",
    title: "Grupo com partes e descarte da menor nota",
    flow: "rule",
    text: "A média final é composta por: Prova (peso 60%), com nota mínima 4,0; e Listas (peso 40%). A nota de Listas é a média aritmética simples de Lista 1, Lista 2 e Lista 3, e a menor nota das listas é descartada. Para aprovação, a média final deve ser no mínimo 5,0.",
    expected: {
      scale: null,
      passing: 5,
      components: [
        { name: "Prova", weight: 60, minimum: 4 },
        {
          name: "Listas",
          weight: 40,
          drop: 1,
          aggregation: "simple",
          items: [
            { name: "Lista 1", weight: null },
            { name: "Lista 2", weight: null },
            { name: "Lista 3", weight: null },
          ],
        },
      ],
      substitute: null,
      recovery: null,
    },
  },
  {
    id: "regra-substitutiva",
    title: "Substitutiva para quem faltou, com atestado",
    flow: "rule",
    text: "Média final = 0,5 x P1 + 0,5 x P2. O estudante que faltar à P1 ou à P2 poderá fazer a prova substitutiva no lugar da prova perdida, mediante apresentação de atestado médico. Aprovação com média 6,0.",
    expected: {
      scale: null,
      passing: 6,
      components: [
        { name: "P1", weight: 50 },
        { name: "P2", weight: 50 },
      ],
      substitute: { appliesTo: "missed", requiresDocument: true, components: ["P1", "P2"] },
      recovery: null,
    },
  },
  {
    id: "regra-recuperacao",
    title: "Recuperação com faixa e média resultante",
    flow: "rule",
    text: "Média final = 40% P1 + 60% P2. Está aprovado quem obtiver média final 6,0. O estudante com média de 3,0 a 5,9 e frequência mínima de 75% poderá fazer a prova de recuperação. Quem for aprovado na recuperação fica com média final 6,0.",
    expected: {
      scale: null,
      passing: 6,
      components: [
        { name: "P1", weight: 40 },
        { name: "P2", weight: 60 },
      ],
      substitute: null,
      recovery: { from: 3, to: 5.9, result: 6, requiresAttendance: true },
    },
  },
  {
    id: "regra-ausente",
    title: "Texto sem regra nenhuma",
    flow: "rule",
    text: "A avaliação será processual e contínua, considerando a participação nas atividades propostas. Os critérios serão combinados com a turma no início das aulas.",
    expected: { scale: null, passing: null, components: [], substitute: null, recovery: null },
  },
];

// Values no rule here uses: a field that stays like this was not read.
const EMPTY: EditorState = {
  scale: "",
  passingGrade: "",
  components: [],
  substitute: { on: false, assessmentId: null, mode: null, leafIds: [], requiresDocument: false, replacedLower: false },
  complementary: { on: false, assessmentId: null, from: "", to: "", setAverageTo: "", requiresAttendance: false, savedAttendance: null },
};

const numberIn = (field: string) => (field === "" ? null : Number(field.replace(",", ".")));
const shown = (value: number | null) => (value === null ? "vazio" : String(value).replace(".", ","));
const quoted = (text: string | null) => (text === null ? "" : ` (lido como "${text}")`);
const yesNo = (value: boolean | null) => (value === null ? "não diz" : value ? "sim" : "não");

const APPLIES = { missed: "a prova perdida", lowest: "a menor nota", either: "as duas coisas" };
const MODE = { replaces_missed: "missed", replaces_lowest: "lowest", replaces_missed_or_lowest: "either" } as const;

// Compares what the editor would show with the answer key. Values come from
// the editor (the same conversion as the app); "the text does not say it" is
// checked in the answer itself, so an invented value counts even when the
// code would refuse it.
export function scoreRule(response: GradingRuleResponse, testCase: RuleCase): Pick<CaseResult, "checks" | "notes"> {
  const { expected } = testCase;
  let ids = 0;
  const { state } = proposalToEditor({
    response,
    assessments: [],
    minimumAttendance: 0.75,
    base: EMPTY,
    newId: () => `id-${++ids}`,
  });
  const checks: Check[] = [];
  const check = (category: Category, ok: boolean, right: string, wrong: string) =>
    checks.push({ category, ok, text: ok ? right : wrong });
  const value = (category: Category, label: string, raw: string | null, field: string, want: number | null) => {
    const read = numberIn(field);
    if (want === null) check(category, raw === null, `${label}: vazio, como no texto`, `${label}: inventado${quoted(raw)}; o texto não diz`);
    else check(category, read === want, `${label}: ${shown(want)}`, `${label}: ${shown(read)}${quoted(raw)}, esperado ${shown(want)}`);
  };

  value("escala", "nota máxima", response.scaleText, state.scale, expected.scale);
  value("aprovação", "média para aprovar", response.passingText, state.passingGrade, expected.passing);

  const used = new Set<number>();
  for (const want of expected.components) {
    const index = response.components.findIndex((read, i) => !used.has(i) && nameKey(read.name) === nameKey(want.name));
    check("componente", index !== -1, `${want.name}: lido`, `${want.name}: não foi lido com este nome`);
    if (index === -1) continue;
    used.add(index);
    const raw = response.components[index];
    const read = state.components[index];
    value("peso", `${want.name}, peso em %`, raw.weightText, read.weight, want.weight);
    value("nota mínima", `${want.name}, nota mínima`, raw.minimumText, read.minimum, want.minimum ?? null);
    value("descarte", `${want.name}, notas descartadas`, raw.dropLowestText, read.drops ? read.dropCount : "", want.drop ?? null);
    const how = raw.aggregationText;
    const wantHow = want.aggregation ?? null;
    check("grupo", how === wantHow, `${want.name}, média do grupo: ${wantHow ?? "não diz"}`, `${want.name}, média do grupo: ${how ?? "não diz"}, esperado ${wantHow ?? "não diz"}`);

    const parts = want.items ?? [];
    for (const part of parts) {
      const item = raw.items.find((i) => nameKey(i.name) === nameKey(part.name));
      check("parte", item !== undefined, `${want.name}, ${part.name}: lida`, `${want.name}, ${part.name}: não foi lida com este nome`);
      if (!item) continue;
      const inEditor = read.items.find((i) => nameKey(i.name) === nameKey(part.name));
      value("peso", `${part.name}, peso em %`, item.weightText, inEditor?.weight ?? "", part.weight);
    }
    for (const item of raw.items) {
      if (parts.some((part) => nameKey(part.name) === nameKey(item.name))) continue;
      check("item a mais", false, "", `${want.name}: parte "${item.name}" lida a mais (não está no gabarito)`);
    }
  }
  response.components.forEach((read, index) => {
    if (!used.has(index)) check("item a mais", false, "", `"${read.name}" lido a mais (não está no gabarito)`);
  });
  if (expected.components.length === 0)
    check("componente", response.components.length === 0, "componentes: nenhum, como no texto", "componentes: inventados; o texto não traz nenhum");

  const { substitute: wantSub, recovery: wantRec } = expected;
  const onOff = (category: Category, on: boolean, want: boolean) =>
    check(category, on === want, `${category}: ${want ? "lida" : "não citada, como no texto"}`, `${category}: ${want ? "não foi lida" : "inventada; o texto não fala dela"}`);

  onOff("substitutiva", state.substitute.on, wantSub !== null);
  if (wantSub && response.substitute) {
    const applies = state.substitute.mode && MODE[state.substitute.mode];
    const label = (key: typeof applies) => (key ? APPLIES[key] : "não diz");
    check("substitutiva", applies === wantSub.appliesTo, `substitutiva vale para: ${label(wantSub.appliesTo)}`, `substitutiva vale para: ${label(applies)}, esperado ${label(wantSub.appliesTo)}`);
    const { requiresDocument } = response.substitute;
    check("substitutiva", requiresDocument === wantSub.requiresDocument, `substitutiva exige documento: ${yesNo(wantSub.requiresDocument)}`, `substitutiva exige documento: ${yesNo(requiresDocument)}, esperado ${yesNo(wantSub.requiresDocument)}`);
    const list = (names: string[]) => [...names].sort().join(", ");
    const covered = list(response.substitute.componentNames);
    const wanted = list(wantSub.components);
    check("substitutiva", nameKey(covered) === nameKey(wanted), `substitutiva cobre: ${wanted || "não diz"}`, `substitutiva cobre: ${covered || "não diz"}, esperado ${wanted || "não diz"}`);
  }

  onOff("recuperação", state.complementary.on, wantRec !== null);
  if (wantRec && response.recovery) {
    const raw = response.recovery;
    const read = state.complementary;
    value("recuperação", "recuperação, de", raw.fromText, read.from, wantRec.from);
    value("recuperação", "recuperação, até", raw.toText, read.to, wantRec.to);
    value("recuperação", "recuperação, média de quem passa", raw.resultText, read.setAverageTo, wantRec.result);
    check("recuperação", raw.requiresAttendance === wantRec.requiresAttendance, `recuperação exige presença: ${yesNo(wantRec.requiresAttendance)}`, `recuperação exige presença: ${yesNo(raw.requiresAttendance)}, esperado ${yesNo(wantRec.requiresAttendance)}`);
  }

  // The sentence about what is not clear is asked for in the instructions and
  // is not a value of the rule: reported, not scored.
  return { checks, notes: response.notes === null ? [] : [`a IA disse: ${response.notes}`] };
}

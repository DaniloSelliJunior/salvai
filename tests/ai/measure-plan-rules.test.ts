import { describe, expect, it } from "vitest";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { runMeasure } from "@/ai/measure";
import { PLAN_RULE_CASES, PLAN_RULE_TEXT_CASES, type PlanRuleCase, planRuleFile } from "@/ai/measure-plan-rules";
import { syllabusInstructions } from "@/ai/syllabus";

// Only fake providers: the author runs `npm run ai:measure -- --planos-regra`.

type Case = (typeof PLAN_RULE_CASES | typeof PLAN_RULE_TEXT_CASES)[number];
type Part = [name: string, weightText: string | null, items: string[], more?: object];
const rule = (parts: Part[], more: object = {}) => ({
  components: parts.map(([name, weightText, items, extra]) => ({ name, weightText, items: items.map((item) => ({ name: item })), ...extra })),
  ...more,
});
const quiz = [1, 2, 3, 4].map((n) => `Questionário ${n}`);

// What a perfect reading of each plan looks like.
const PERFECT: Record<string, { rule: object; contradictions?: string[] }> = {
  "plano-siglas": {
    rule: rule([["MP", "0,75", ["P1", "P2"], { aggregationText: "simple" }], ["MT", "0,25", ["T1", "T2", "T3"]]], {
      passingText: "6,0",
      substitute: { assessmentName: "SUB", appliesTo: "lowest", componentNames: ["MP"] },
    }),
  },
  "plano-porcentagem": {
    rule: rule([["1a prova", "35 %", ["1a prova"]], ["2a prova", "35 %", ["2a prova"]], ["relatorio", "30%", ["relatorio de laboratorio"]]], { passingText: "5" }),
  },
  "plano-pontos": {
    rule: rule([["Avaliação Parcial", "25 pontos", ["Avaliação Parcial"]], ["Avaliação Final", "45 pontos", ["Avaliação Final"]], ["Maquete", "30 pontos", ["Maquete"]]], { passingText: "60 pontos" }),
  },
  "plano-descarte": {
    rule: rule([["prova", "60%", ["Prova única"]], ["questionários", "40%", quiz, { aggregationText: "simple", dropLowestText: "o de menor nota é desconsiderado" }]], { passingText: "7,0" }),
  },
  "plano-sem-pesos": { rule: rule([["prova escrita", null, ["Prova escrita"]], ["seminários", null, ["Seminário A", "Seminário B"]]]) },
  "plano-geometrica": { rule: rule([], { unsupportedReason: "É uma média geométrica." }) },
  "plano-contradicao": {
    rule: rule([["MP", "0,5", ["P1", "P2"], { aggregationText: "simple" }], ["MT", "0,5", []]], { passingText: "6,0" }),
    contradictions: ["O critério fala em 4 trabalhos, e o cronograma traz 5."],
  },
};

const pdfAnswer = ({ id, assessments }: PlanRuleCase, answer = PERFECT[id]) =>
  textReply(JSON.stringify({ assessments: assessments.map(({ label, kind }) => ({ name: label, kind, page: 2 })), gradingRule: { text: "…", page: 1 }, contradictions: [], ...answer }));

async function run(cases: Case[], replies: ReturnType<typeof textReply>[]) {
  const lines: string[] = [];
  const provider = new FakeAiProvider(replies);
  const results = await runMeasure(provider, (line) => lines.push(line), { cases });
  const wrong = results.flatMap(({ checks }) => checks.filter(({ ok }) => !ok).map(({ text }) => text));
  return { results, provider, wrong, output: lines.join("\n") };
}
const caseOf = (id: string, list: Case[] = PLAN_RULE_CASES) => list.find((testCase) => testCase.id === id)!;

describe("the plans of --planos-regra", () => {
  it("a perfect reading gets everything right, with one call per plan, with the file", async () => {
    const { results, wrong, provider } = await run(PLAN_RULE_CASES, PLAN_RULE_CASES.map((testCase) => pdfAnswer(testCase)));
    expect(results.map(({ failure }) => failure)).toEqual(PLAN_RULE_CASES.map(() => null));
    expect(wrong).toEqual([]);
    expect(provider.requests).toHaveLength(7);
    expect(provider.requests.every(({ file }) => file?.mimeType === "application/pdf")).toBe(true);
  });

  it("--antes sends only the text and scores the same lines", async () => {
    const answers = PLAN_RULE_TEXT_CASES.map(({ id }) => textReply(JSON.stringify(PERFECT[id].rule)));
    const { results, provider } = await run(PLAN_RULE_TEXT_CASES, answers);
    expect(provider.requests.every(({ file, text }) => file === undefined && Boolean(text))).toBe(true);
    const now = await run(PLAN_RULE_CASES, PLAN_RULE_CASES.map((testCase) => pdfAnswer(testCase)));
    expect(results.map(({ checks }) => checks.length)).toEqual(now.results.map(({ checks }) => checks.length));
  });

  it("the problem that started this: from the text alone, MP and MT get no assessment", async () => {
    const text = rule([["MP", "0,75", []], ["MT", "0,25", []]], { passingText: "6,0", substitute: { appliesTo: "lowest", componentNames: ["MP"] } });
    const { wrong } = await run([caseOf("plano-siglas", PLAN_RULE_TEXT_CASES)], [textReply(JSON.stringify(text))]);
    expect(wrong).toContain("MP: entram nenhuma; esperado P1, P2");
    expect(wrong).toContain("MT: entram nenhuma; esperado T1, T2, T3");
  });

  it.each([
    ["plano-geometrica", { rule: rule([["P1", "0,5", ["P1"]], ["P2", "0,5", ["P2"]]]) }, "propôs uma regra para uma fórmula que não cabe"],
    ["plano-sem-pesos", { rule: rule([["Prova", "50%", ["Prova escrita"]]]) }, "pesos inventados em Prova"],
    ["plano-contradicao", { rule: PERFECT["plano-contradicao"].rule }, "contradição do plano: não foi apontada"],
    ["plano-descarte", { rule: rule([["prova", "60%", ["Prova única"]], ["questionários", "40%", quiz]]) }, "QUESTIONARIOS: descarte vazio, esperado 1"],
  ])("flags a wrong reading of %s", async (id, answer, line) => {
    const { wrong } = await run([caseOf(id)], [pdfAnswer(caseOf(id), answer)]);
    expect(wrong).toContain(line);
  });

  it("the files are PDFs, and no text of them is an example of the instructions", () => {
    for (const testCase of PLAN_RULE_CASES) {
      expect(new TextDecoder("latin1").decode(planRuleFile(testCase).bytes.slice(0, 5))).toBe("%PDF-");
      expect(syllabusInstructions()).not.toContain(testCase.text);
    }
  });
});

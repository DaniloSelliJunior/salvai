import { describe, expect, it } from "vitest";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import type { GradingRuleResponse } from "@/ai/grading-rule";
import { runMeasure } from "@/ai/measure";
import { MEASURE_CASES } from "@/ai/measure-cases";
import { RULE_CASES } from "@/ai/measure-rules";

// Only fake providers: `npm run ai:measure -- --regras` makes real calls, and
// it is run by the author by hand.

type Component = GradingRuleResponse["components"][number];
const component = (name: string, weightText: string | null, values: Partial<Component> = {}): Component => ({
  name,
  weightText,
  minimumText: null,
  aggregationText: null,
  dropLowestText: null,
  items: [],
  ...values,
});
const rule = (values: Partial<GradingRuleResponse>): GradingRuleResponse => ({
  scaleText: null,
  passingText: null,
  components: [],
  substitute: null,
  recovery: null,
  unsupportedReason: null,
  notes: null,
  ...values,
});

// What a perfect transcription of each text looks like.
const PERFECT: Record<string, GradingRuleResponse> = {
  "regra-ponderada": rule({
    scaleText: "0 a 10",
    passingText: "igual ou superior a 6,0",
    components: [component("P1", "30%"), component("P2", "30%"), component("Trabalho", "40%")],
  }),
  "regra-grupo": rule({
    passingText: "no mínimo 5,0",
    components: [
      component("Prova", "peso 60%", { minimumText: "4,0" }),
      component("Listas", "40%", {
        aggregationText: "simple",
        dropLowestText: "a menor nota das listas é descartada",
        items: ["Lista 1", "Lista 2", "Lista 3"].map((name) => ({ name, weightText: null })),
      }),
    ],
  }),
  "regra-substitutiva": rule({
    passingText: "6,0",
    components: [component("P1", "0,5"), component("P2", "0,5")],
    substitute: { assessmentName: null, appliesTo: "missed", requiresDocument: true, componentNames: ["P2", "P1"] },
  }),
  "regra-recuperacao": rule({
    passingText: "6,0",
    components: [component("P1", "40%"), component("P2", "60%")],
    recovery: { assessmentName: null, fromText: "3,0", toText: "5,9", resultText: "6,0", requiresAttendance: true },
  }),
  "regra-ausente": rule({ notes: "O texto não traz a regra." }),
};

async function run(answers: Record<string, GradingRuleResponse>, only?: string) {
  const cases = only ? RULE_CASES.filter(({ id }) => id === only) : RULE_CASES;
  const provider = new FakeAiProvider(cases.map(({ id }) => textReply(JSON.stringify(answers[id]))));
  const lines: string[] = [];
  const results = await runMeasure(provider, (line) => lines.push(line), { cases: RULE_CASES, only });
  return { provider, results, output: lines.join("\n") };
}
const wrongOf = async (id: string, answer: GradingRuleResponse) =>
  (await run({ [id]: answer }, id)).results[0].checks.filter((check) => !check.ok).map((check) => check.text);

describe("npm run ai:measure -- --regras (fake providers only)", () => {
  it("scores a perfect transcription as all right, with one text-only call per case", async () => {
    const { provider, results, output } = await run(PERFECT);
    expect(results.flatMap((result) => result.checks).filter((check) => !check.ok)).toEqual([]);
    expect(results.map((result) => result.failure)).toEqual([null, null, null, null, null]);
    const total = results.flatMap((result) => result.checks).length;
    expect(output).toContain(`conferências certas: ${total} de ${total}`);
    expect(output).toContain("certo   Listas, notas descartadas: 1");
    expect(provider.requests).toHaveLength(5);
    provider.requests.forEach((request, index) => {
      expect(request.file).toBeUndefined();
      expect(request.text).toContain(RULE_CASES[index].text);
    });
  });

  it("counts every value as invented when the text has no rule", async () => {
    const wrong = await wrongOf(
      "regra-ausente",
      rule({
        scaleText: "0 a 10",
        passingText: "seis", // the code would not read it: still invented
        components: [component("Participação", "100%")],
        substitute: { assessmentName: null, appliesTo: null, requiresDocument: null, componentNames: [] },
        recovery: { assessmentName: null, fromText: null, toText: null, resultText: null, requiresAttendance: null },
      }),
    );
    expect(wrong).toEqual([
      'nota máxima: inventado (lido como "0 a 10"); o texto não diz',
      'média para aprovar: inventado (lido como "seis"); o texto não diz',
      '"Participação" lido a mais (não está no gabarito)',
      "componentes: inventados; o texto não traz nenhum",
      "substitutiva: inventada; o texto não fala dela",
      "recuperação: inventada; o texto não fala dela",
    ]);
  });

  it("reports the sentence about what is not clear without scoring it", async () => {
    const { results, output } = await run(PERFECT, "regra-ausente");
    expect(results[0].checks.every((check) => check.ok)).toBe(true);
    expect(output).toContain("(só informação) a IA disse: O texto não traz a regra.");
  });

  it("flags a wrong weight, a part not read, and what the text did not say", async () => {
    const answer = structuredClone(PERFECT["regra-grupo"]);
    answer.scaleText = "0 a 10";
    answer.components[0].weightText = "6";
    answer.components[1].dropLowestText = null;
    answer.components[1].items.pop();
    expect(await wrongOf("regra-grupo", answer)).toEqual([
      'nota máxima: inventado (lido como "0 a 10"); o texto não diz',
      'Prova, peso em %: vazio (lido como "6"), esperado 60',
      "Listas, notas descartadas: vazio, esperado 1",
      "Listas, Lista 3: não foi lida com este nome",
    ]);
  });

  it("flags the substitute and the recovery read wrong, or not read", async () => {
    const substitute = { assessmentName: null, appliesTo: "either" as const, requiresDocument: null, componentNames: ["P1"] };
    expect(await wrongOf("regra-substitutiva", { ...PERFECT["regra-substitutiva"], substitute })).toEqual([
      "substitutiva vale para: as duas coisas, esperado a prova perdida",
      "substitutiva exige documento: não diz, esperado sim",
      "substitutiva cobre: P1, esperado P1, P2",
    ]);
    const recovery = { assessmentName: null, fromText: "3,0", toText: "6,0", resultText: null, requiresAttendance: true };
    expect(await wrongOf("regra-recuperacao", { ...PERFECT["regra-recuperacao"], recovery })).toEqual([
      'recuperação, até: 6 (lido como "6,0"), esperado 5,9',
      "recuperação, média de quem passa: vazio, esperado 6",
    ]);
    expect(await wrongOf("regra-recuperacao", { ...PERFECT["regra-recuperacao"], recovery: null })).toEqual([
      "recuperação: não foi lida",
    ]);
  });

  it("stays out of the usual measurement, which still has four files", () => {
    expect(MEASURE_CASES).toHaveLength(4);
    expect(MEASURE_CASES.some(({ id }) => RULE_CASES.some((rule) => rule.id === id))).toBe(false);
  });
});

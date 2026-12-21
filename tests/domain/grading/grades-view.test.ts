import { describe, expect, it } from "vitest";
import { computeGrades } from "@/domain/grading/compute-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { type ViewAssessment, averageText, buildGradesView } from "@/domain/grading/grades-view";
import { gradingRuleSchema } from "@/domain/grading/rule";

const assessment = (id: string, values: Partial<ViewAssessment> = {}): ViewAssessment => ({
  id,
  name: id,
  kind: "exam",
  role: "regular",
  ruleKey: id,
  weight: null,
  grade: null,
  maxGrade: null,
  missed: false,
  date: null,
  ...values,
});

const rule = gradingRuleSchema.parse({
  version: 1,
  passingGrade: 6,
  components: [
    { id: "P1", name: "P1", weight: 0.3 },
    { id: "P2", name: "P2", weight: 0.4, minimumGrade: 4 },
    { id: "T", name: "Trabalhos", weight: 0.3, items: [{ id: "T1" }, { id: "T2" }, { id: "T3" }], dropLowest: 1 },
  ],
  substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"] },
});
const all = (grades: Record<string, number>) =>
  ["P1", "P2", "T1", "T2", "T3"].map((id) => assessment(id, { grade: grades[id] ?? null }));

describe("averageText", () => {
  it("has one decimal, and two when one would seem to cross the passing grade", () => {
    expect(averageText(6.857, 6)).toBe("6,9");
    expect(averageText(5.96, 6)).toBe("5,96");
    expect(averageText(6.04, 6)).toBe("6,0");
    expect(averageText(5.94, 6)).toBe("5,9");
  });
});

describe("buildGradesView", () => {
  it("sums up what has a grade, what is missing and what is needed", () => {
    const { summary } = buildGradesView(rule, all({ P1: 6, P2: 7.5 }), false);
    expect(summary).toMatchObject({
      averageLabel: "Média parcial (só o que já tem nota)",
      averageText: "6,9",
      pointsText: "Já vale 4,8 pontos de 10 · faltam T1, T2 e T3",
      status: "in_progress",
      neededText: "Para fechar com média 6,0, tirando a mesma nota em tudo que falta, você precisa de 4,0.",
      calculation: ["Média: (6,0 × 30% + 7,5 × 40%) ÷ 70% = 6,86, que aparece como 6,9"],
    });
  });

  it("shows the group with its partial grade, and its own line in the calculation", () => {
    const { summary, groups } = buildGradesView(rule, all({ T1: 8, T2: 5 }), false);
    expect(groups[2]).toMatchObject({
      row: { name: "Trabalhos", weightText: "30%", note: "Média simples dos itens, sem a menor nota.", assessment: null },
      partialText: "8,0",
    });
    expect(groups[2].items?.map((item) => [item.name, item.weightText, item.assessment?.gradeInput])).toEqual([
      ["T1", "peso igual", "8"],
      ["T2", "peso igual", "5"],
      ["T3", "peso igual", ""],
    ]);
    expect(summary?.calculation[0]).toBe("Trabalhos: 8,0 (a menor nota ficou de fora)");
    expect(groups[1].row.minimumText).toBe("4,0");
    expect(summary?.explanation).toBe("Na P2 você precisa de pelo menos 4,0.");
  });

  it("the final average, with nothing left to ask for", () => {
    const { summary } = buildGradesView(rule, all({ P1: 6, P2: 6, T1: 6, T2: 6, T3: 6 }), false);
    expect(summary).toMatchObject({
      averageLabel: "Média final",
      averageText: "6,0",
      pointsText: "Todas as notas já entraram na conta.",
      status: "passed",
      neededText: null,
    });
    expect(summary?.calculation.at(-1)).toBe("Média: 6,0 × 30% + 6,0 × 40% + 6,0 × 30% = 6,0");
  });

  it("says when passing is not possible, and when any grade is enough", () => {
    expect(buildGradesView(rule, all({ P1: 0, P2: 4, T1: 10, T2: 10 }), false).summary?.neededText).toContain("Não é possível fechar com média 6,0");
    expect(buildGradesView(rule, all({ P1: 10, P2: 10 }), false).summary?.neededText).toBe("Qualquer nota no que falta já fecha com média 6,0.");
  });

  it("a missed exam waits for the substitute, by name", () => {
    const list = all({ P2: 8, T1: 8, T2: 8, T3: 8 }).map((a) => (a.id === "P1" ? { ...a, missed: true } : a));
    const { summary, groups } = buildGradesView(rule, [...list, assessment("Sub", { role: "substitute", ruleKey: null })], false);
    expect(summary?.pointsText).toContain("falta a substitutiva de P1");
    expect(groups[0].row.assessment).toMatchObject({ missed: true, canBeMissed: true });
    expect(groups.at(-1)?.row).toMatchObject({ name: "Sub", note: "Substitutiva: só entra quando a regra permite.", assessment: { canBeMissed: false } });
  });

  it("the default rule: weights that do not reach 100% and an assessment without weight", () => {
    const list = [assessment("a", { name: "P1", weight: 0.3, grade: 7, ruleKey: null }), assessment("b", { name: "Seminário", ruleKey: null, kind: "assignment" })];
    const { summary, groups } = buildGradesView(defaultGradingRule(list), list, true);
    expect(summary?.averageText).toBe("7,0");
    expect(groups.map(({ row }) => [row.name, row.weightText, row.note])).toEqual([
      ["P1", "30%", null],
      ["Seminário", "sem peso", "Fora da média: falta o peso."],
    ]);
    expect(groups[1].row.assessment?.canBeMissed).toBe(false);
  });

  it("points are out of what the weights add up to", () => {
    const list = [assessment("a", { name: "P1", weight: 0.3, grade: 7 }), assessment("b", { name: "P2", weight: 0.3 })];
    expect(buildGradesView(defaultGradingRule(list), list, true).summary?.pointsText).toBe("Já vale 2,1 pontos de 6 · falta P2");
  });

  it("without any weight there is no average, and the rows stay", () => {
    const list = [assessment("a", { name: "P1" })];
    expect(buildGradesView(null, list, true)).toMatchObject({ summary: null, groups: [{ row: { name: "P1", weightText: "sem peso" } }] });
  });

  it("a part of the rule without an assessment, and one the rule does not know", () => {
    const { groups } = buildGradesView(rule, [assessment("P1"), assessment("X", { ruleKey: null })], false);
    expect(groups[1].row).toMatchObject({ assessment: null, note: "Sem avaliação cadastrada para esta parte da regra." });
    expect(groups.at(-1)?.row.note).toBe("Fora da média: a regra não cita esta avaliação.");
  });

  it("a long list of names is cut", () => {
    const list = ["A", "B", "C", "D", "E", "F"].map((id) => assessment(id, { weight: 0.1, grade: id === "A" ? 5 : null }));
    list.push(assessment("G", { weight: 0.1 }));
    expect(buildGradesView(defaultGradingRule(list), list, true).summary?.pointsText).toContain("faltam B, C, D, E e mais 2");
  });
});

it('calls the complementary exam "Recuperação" in every text', () => {
  const rule = gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [{ id: "P1", name: "P1", weight: 0.5, minimumGrade: 4 }, { id: "P2", name: "P2", weight: 0.5 }],
    complementary: { ifAverageBetween: [3, 5.99], onPass: { setAverageTo: 6 }, onFail: "keep" },
  });
  const texts = (p1: number, p2: number | null, recovery: number | null) => {
    const base = { ruleKey: null, maxGrade: null, missed: false, kind: "exam" as const, weight: null, date: null };
    const view = buildGradesView(
      rule,
      [
        { ...base, id: "a", name: "P1", role: "regular", ruleKey: "P1", grade: p1 },
        { ...base, id: "b", name: "P2", role: "regular", ruleKey: "P2", grade: p2 },
        { ...base, id: "c", name: "Final", role: "complementary", grade: recovery },
      ],
      false,
    );
    const reasons = computeGrades(rule, {
      byId: { P1: { grade: p1 }, P2: { grade: p2 } },
      complementary: { grade: recovery },
    }).reasons.map((reason) => reason.message);
    return [...reasons, JSON.stringify(view)].join(" ");
  };
  const all = {
    passed: texts(5, 5, 7),
    failed: texts(5, 5, 4),
    ignored: texts(8, 8, 9),
    canStill: texts(3, 6, null),
    impossible: texts(0, null, null),
  };
  expect(all.passed).toContain("A recuperação levou a média final de 5,0 para 6,0.");
  expect(all.passed).toContain("Depois da recuperação: 6,0");
  expect(all.passed).toContain("Recuperação: só entra quando a regra permite.");
  expect(all.failed).toContain("na recuperação, abaixo de 6,0");
  expect(all.ignored).toContain("A nota da recuperação não entrou");
  expect(all.canStill).toContain("Ainda dá para passar com a substitutiva ou a recuperação.");
  expect(all.impossible).toContain("A recuperação não entra nesta conta.");
  for (const text of Object.values(all)) expect(text).not.toMatch(/complementar[^y]/i);
});

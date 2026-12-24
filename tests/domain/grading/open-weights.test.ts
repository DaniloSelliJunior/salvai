import { describe, expect, it } from "vitest";
import { type AttendanceInput, computeGrades } from "@/domain/grading/compute-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { type ViewAssessment, buildGradesView } from "@/domain/grading/grades-view";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { applySimulation, simulationVerdict, startSimulation } from "@/domain/grading/simulation";

// The average only closes when the weights in use reach 100% and, in the
// default rule, no regular assessment is without a weight. Before that no
// screen may say "Aprovado" or "Reprovado por nota" (docs/especificacao.md, section 9).
const assessment = (id: string, weight: number | null, grade: number | null = null, values: Partial<ViewAssessment> = {}): ViewAssessment => ({
  id,
  name: id,
  kind: "exam",
  role: "regular",
  ruleKey: null,
  weight,
  grade,
  maxGrade: null,
  missed: false,
  date: null,
  ...values,
});
const byDefault = (list: ViewAssessment[], attendance?: AttendanceInput) =>
  buildGradesView(defaultGradingRule(list), list, true, attendance).summary!;
const SUM_30 = "Os pesos cadastrados somam 30%. Faltam 70% para fechar a média.";

describe("the default rule", () => {
  it.each([7, 5, 0])("a single exam that weighs less than the whole, with grade %s, is still in progress", (grade) => {
    const summary = byDefault([assessment("P1", 0.3, grade)]);
    expect(summary).toMatchObject({
      complete: false,
      averageLabel: "Média parcial (só o que já tem nota)",
      status: "in_progress",
      openWeights: SUM_30,
      explanation: SUM_30,
      neededText: null,
    });
    expect(summary.averageText).not.toBeNull();
  });

  it("does not leave a loose 'faltam' when everything has a grade", () => {
    expect(byDefault([assessment("P1", 0.3, 7)]).pointsText).toBe("Já vale 2,1 pontos de 3");
  });

  it("says which assessment has no weight, even when the others reach 100%", () => {
    expect(byDefault([assessment("P1", 0.3, 7), assessment("P2", null)]).openWeights).toBe(`${SUM_30} P2 está sem peso.`);
    const full = byDefault([assessment("P1", 1, 7), assessment("P2", null), assessment("Lista", null)]);
    expect(full).toMatchObject({ status: "in_progress", complete: false, openWeights: "P2 e Lista estão sem peso.", neededText: null });
  });

  it("a substitute or a recovery without a weight does not hold the average", () => {
    const list = [assessment("P1", 1, 7), assessment("Sub", null, null, { role: "substitute" }), assessment("Rec", null, null, { role: "complementary" })];
    expect(byDefault(list)).toMatchObject({ status: "passed", complete: true, openWeights: null });
  });

  it("closes with 100%, with more, and with thirds rounded to one decimal", () => {
    expect(byDefault([assessment("P1", 0.4, 7), assessment("P2", 0.6, 7)]).status).toBe("passed");
    expect(byDefault([assessment("P1", 0.7, 5), assessment("P2", 0.6, 5)]).status).toBe("failed");
    const third = [0.333, 0.333, 0.333].map((weight, index) => assessment(`P${index}`, weight, 7));
    expect(byDefault(third)).toMatchObject({ status: "passed", complete: true, openWeights: null });
    expect(byDefault([assessment("P1", 0.5, 7), assessment("P2", 0.49, 7)])).toMatchObject({
      status: "in_progress",
      openWeights: "Os pesos cadastrados somam 99%. Falta 1% para fechar a média.",
    });
  });

  it("with a grade still missing, 'quanto preciso' is not answered either", () => {
    const summary = byDefault([assessment("P1", 0.3, 7), assessment("P2", 0.3)]);
    expect(summary).toMatchObject({ status: "in_progress", neededText: null });
    expect(summary.pointsText).toBe("Já vale 2,1 pontos de 6 · falta P2");
  });

  it("failing by absence does not depend on the weights", () => {
    expect(byDefault([assessment("P1", 0.3, 9)], { attended: 0.5, minimum: 0.75 })).toMatchObject({ status: "failed_attendance", complete: false });
  });
});

describe("a saved rule", () => {
  const rule = (extra: object = {}) =>
    gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [
        { id: "P1", name: "P1", weight: 0.3, minimumGrade: 4 },
        { id: "P2", name: "P2", weight: 0.3 },
      ],
      ...extra,
    });

  it("no verdict by the average, by a minimum or by a recovery", () => {
    const recovery = { complementary: { ifAverageBetween: [3, 5.99], onPass: { setAverageTo: 6 }, onFail: "keep" } };
    for (const [p1, p2, extra, complementary] of [
      [9, 9, {}, null],
      [5, 5, {}, null],
      [2, 9, {}, null], // below the minimum of P1
      [5, 5, recovery, null],
      [5, 5, recovery, { grade: 8 }],
    ] as const) {
      const result = computeGrades(rule(extra), { byId: { P1: { grade: p1 }, P2: { grade: p2 } }, complementary });
      expect(result).toMatchObject({ status: "in_progress", finalAverage: null });
      expect(result.reasons[0].message).toBe("Os pesos cadastrados somam 60%. Faltam 40% para fechar a média.");
    }
  });

  it("an assessment outside the rule, with or without a weight, does not hold the average", () => {
    const full = gradingRuleSchema.parse({ version: 1, passingGrade: 6, components: [{ id: "P1", name: "P1", weight: 1 }] });
    const list = [assessment("P1", null, 7, { ruleKey: "P1" }), assessment("Extra", null)];
    expect(buildGradesView(full, list, false).summary).toMatchObject({ status: "passed", openWeights: null });
  });
});

describe("'Simular nota'", () => {
  const simulate = (list: ViewAssessment[], typed: Record<string, string>, attendance?: AttendanceInput) => {
    const rule = defaultGradingRule(list)!;
    const { assessments } = applySimulation(startSimulation({ rule, assessments: list, isDefaultRule: true }), typed);
    const summary = buildGradesView(rule, assessments, true, attendance).summary!;
    return { summary, verdict: simulationVerdict(summary) };
  };

  it("does not say whether the student would pass", () => {
    const { summary, verdict } = simulate([assessment("P1", 0.3)], { P1: "10" });
    expect(verdict).toBeNull();
    expect(summary).toMatchObject({ complete: false, averageText: "10,0", explanation: SUM_30, neededText: null });
  });

  it("still says when it would fail by absence, with every grade typed", () => {
    expect(simulate([assessment("P1", 0.3)], { P1: "10" }, { attended: 0.5, minimum: 0.75 }).verdict).toBe("Você reprovaria por falta");
    expect(simulate([assessment("P1", 0.3)], {}, { attended: 0.5, minimum: 0.75 }).verdict).toBeNull();
  });
});

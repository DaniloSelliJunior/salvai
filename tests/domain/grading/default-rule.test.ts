import { describe, expect, it } from "vitest";
import { computeGrades } from "@/domain/grading/compute-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { gradeInputText, parseGradeText } from "@/domain/grading/grade-text";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { type GradedAssessment, toGrades } from "@/domain/grading/to-grades";

const assessment = (id: string, values: Partial<GradedAssessment> = {}): GradedAssessment => ({
  id,
  name: id,
  weight: 1,
  role: "regular",
  ruleKey: null,
  grade: null,
  maxGrade: null,
  missed: false,
  ...values,
});

describe("defaultGradingRule", () => {
  it("one component per assessment with a weight, scale 10, passing with 6, nothing else", () => {
    const rule = defaultGradingRule([
      { id: "a", name: "P1", weight: 0.4 },
      { id: "b", name: "P2", weight: 0.6 },
      { id: "c", name: "Lista", weight: null },
    ])!;
    expect(rule).toMatchObject({ scale: 10, passingGrade: 6 });
    expect(rule.components.map(({ id, name, weight }) => [id, name, weight])).toEqual([["a", "P1", 0.4], ["b", "P2", 0.6]]);
    expect(rule.substituteExam).toBeUndefined();
    expect(gradingRuleSchema.parse(rule)).toEqual(rule);
  });

  it("is null when no assessment has a weight", () => {
    expect(defaultGradingRule([])).toBeNull();
    expect(defaultGradingRule([{ id: "a", name: "P1", weight: null }])).toBeNull();
  });
});

describe("toGrades", () => {
  it("names by id in the default rule and by rule key in a saved one", () => {
    const list = [assessment("a", { ruleKey: "P1", grade: 7 }), assessment("b", { grade: 5 })];
    expect(Object.keys(toGrades(list, true).byId)).toEqual(["a", "b"]);
    expect(Object.keys(toGrades(list, false).byId)).toEqual(["P1"]);
  });

  it("puts the substitute and the complementary in their place", () => {
    const rule = gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [{ id: "P1", name: "P1", weight: 1 }],
      substituteExam: { mode: "replaces_missed", componentIds: ["P1"] },
    });
    const list = [assessment("a", { ruleKey: "P1", missed: true }), assessment("s", { role: "substitute", grade: 8 })];
    expect(computeGrades(rule, toGrades(list, false))).toMatchObject({ finalAverage: 8, status: "passed" });
  });
});

describe("parseGradeText", () => {
  it("accepts a comma or a dot, zero, the maximum and empty", () => {
    expect(["7,5", " 7.5 ", "0", "10", ""].map((text) => parseGradeText(text, 10))).toEqual(
      [7.5, 7.5, 0, 10, null].map((grade) => ({ ok: true, grade })),
    );
  });

  it("refuses anything else, naming the range", () => {
    for (const text of ["11", "10,1", "-1", "sete", "7,", "1e1", "7,5,0"])
      expect(parseGradeText(text, 10)).toEqual({ ok: false, message: "Use um número de 0 a 10." });
    expect(parseGradeText("3", 2.5)).toEqual({ ok: false, message: "Use um número de 0 a 2,5." });
  });

  it("writes it back with a comma", () => {
    expect([7.5, 10, null].map(gradeInputText)).toEqual(["7,5", "10", ""]);
  });
});

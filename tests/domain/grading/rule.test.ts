import { describe, expect, it } from "vitest";

import { gradingRuleSchema, isUsableRule } from "@/domain/grading/rule";

const base = { version: 1, passingGrade: 6, components: [{ id: "P1", name: "P1", weight: 1 }] };
const messages = (value: unknown) => gradingRuleSchema.safeParse(value).error?.issues.map((issue) => issue.message) ?? [];

describe("gradingRuleSchema", () => {
  it("fills the defaults and survives a round trip through JSON", () => {
    const rule = gradingRuleSchema.parse(base);
    expect(rule).toMatchObject({ scale: 10, customFormula: null });
    expect(rule.components[0].aggregation).toBe("average");
    expect(gradingRuleSchema.parse(JSON.parse(JSON.stringify(rule)))).toEqual(rule);
  });

  it("accepts weights that do not add up to 100%: that is a warning in the result", () => {
    expect(messages({ ...base, components: [{ id: "P1", name: "P1", weight: 0.4 }] })).toEqual([]);
  });

  it("refuses a custom formula, another version and unknown fields", () => {
    expect(gradingRuleSchema.safeParse({ ...base, customFormula: "(P1 + P2) / 2" }).success).toBe(false);
    expect(gradingRuleSchema.safeParse({ ...base, version: 2 }).success).toBe(false);
    expect(gradingRuleSchema.safeParse({ ...base, recovery: {} }).success).toBe(false);
    // Its only source is courses.minimum_attendance.
    expect(gradingRuleSchema.safeParse({ ...base, minimumAttendance: 0.75 }).success).toBe(false);
  });

  it("refuses repeated ids, also between a component and an item", () => {
    const components = [
      { id: "P1", name: "P1", weight: 0.5 },
      { id: "AP", name: "APs", weight: 0.5, items: [{ id: "P1" }] },
    ];
    expect(messages({ ...base, components })).toEqual(['O identificador "P1" aparece mais de uma vez na regra.']);
  });

  it("refuses weighted items without weight and a drop that would leave no grade", () => {
    const group = { id: "AP", name: "APs", weight: 1, items: [{ id: "AP1" }, { id: "AP2", weight: 0.5 }] };
    expect(messages({ ...base, components: [{ ...group, aggregation: "weighted" }] })).toEqual([
      "Informe o peso de cada item do componente.",
    ]);
    expect(messages({ ...base, components: [{ ...group, dropLowest: 2 }] })).toHaveLength(1);
    expect(messages({ ...base, components: [{ ...base.components[0], dropLowest: 1 }] })).toHaveLength(1);
  });

  it("refuses a substitute for an unknown assessment, an inverted range and grades above the scale", () => {
    const substituteExam = { mode: "replaces_missed", componentIds: ["P9"] };
    expect(messages({ ...base, substituteExam })[0]).toContain('"P9"');
    const complementary = { ifAverageBetween: [6, 5], onPass: { setAverageTo: 6 }, onFail: "keep" };
    expect(messages({ ...base, complementary })).toEqual(["A faixa da recuperação está invertida."]);
    expect(messages({ ...base, passingGrade: 60 })).toHaveLength(1);
  });
});

it("only a rule this version can read is a saved rule in use", () => {
  const rule = { version: 1, passingGrade: 6, components: [{ id: "P1", name: "P1", weight: 1 }] };
  expect([null, { version: 9 }, rule].map(isUsableRule)).toEqual([false, false, true]);
});

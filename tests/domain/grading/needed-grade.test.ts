import { describe, expect, it } from "vitest";

import { neededGrade } from "@/domain/grading/needed-grade";
import { gradingRuleSchema } from "@/domain/grading/rule";

import { es1Rule, grades, with75 } from "./fixtures";

const rule = (second: object = {}, extra: object = {}) =>
  gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [
      { id: "P1", name: "P1", weight: 0.5 },
      { id: "P2", name: "P2", weight: 0.5, ...second },
    ],
    ...extra,
  });

describe("neededGrade", () => {
  it("finds the lowest grade that passes, in steps of 0.1", () => {
    expect(neededGrade(rule(), grades({ P1: 5 }), ["P2"])).toEqual({ possible: true, grade: 7 });
    expect(neededGrade(rule(), grades({}), ["P1", "P2"])).toEqual({ possible: true, grade: 6 });
  });

  it("says when it is not possible, by the average or by the attendance", () => {
    expect(neededGrade(rule(), grades({ P1: 1.9 }), ["P2"])).toEqual({ possible: false });
    expect(neededGrade(rule(), grades({ P1: 9 }), ["P2"], with75(0.7))).toEqual({ possible: false });
  });

  it("answers 0 when already passed", () => {
    const heavy = gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [
        { id: "P1", name: "P1", weight: 0.8 },
        { id: "P2", name: "P2", weight: 0.2 },
      ],
    });
    expect(neededGrade(heavy, grades({ P1: 9 }), ["P2"])).toEqual({ possible: true, grade: 0 });
    expect(neededGrade(rule(), grades({ P1: 9, P2: 9 }), [])).toEqual({ possible: true, grade: 0 });
    expect(neededGrade(rule(), grades({ P1: 2, P2: 2 }), [])).toEqual({ possible: false });
  });

  it("never answers below the minimum of the component", () => {
    expect(neededGrade(rule({ minimumGrade: 4 }), grades({ P1: 10 }), ["P2"])).toEqual({ possible: true, grade: 4 });
    expect(neededGrade(rule({ minimumGrade: 4 }), grades({ P1: 5 }), ["P2"])).toEqual({ possible: true, grade: 7 });
  });

  it("is not possible when another component is already below its minimum", () => {
    expect(neededGrade(rule({ minimumGrade: 4 }), grades({ P2: 3 }), ["P1"])).toEqual({ possible: false });
  });

  it("counts as zero what has no grade and is not pending", () => {
    expect(neededGrade(rule(), grades({}), ["P1"])).toEqual({ possible: false });
  });

  it("uses the grade of the substitute for a missed exam", () => {
    const withSubstitute = rule({}, { substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"] } });
    const missed = { byId: { P1: { grade: 8 }, P2: { grade: null, missed: true } } };
    expect(neededGrade(withSubstitute, missed, ["P2"])).toEqual({ possible: true, grade: 4 });
  });

  it("answers the same as replaces_missed when the mode also covers the lowest grade", () => {
    const of = (mode: string) => rule({}, { substituteExam: { mode, componentIds: ["P1", "P2"] } });
    const input = { byId: { P1: { grade: null, missed: true }, P2: { grade: 8 } } };
    const answer = neededGrade(of("replaces_missed_or_lowest"), input, ["P1"]);
    expect(answer).toMatchObject({ possible: true });
    expect(answer).toEqual(neededGrade(of("replaces_missed"), input, ["P1"]));
  });

  it("follows nested weights and dropped grades", () => {
    // 0.3 x 6 + 0.3 x 6 + 0.3 x (0.4 x 5 + 0.6 x n) + 0.1 x 6 >= 6
    const known = grades({ P1: 6, P2: 6, S1: 5, AP1: 6, AP2: 6, AP3: 0 });
    expect(neededGrade(es1Rule, known, ["S2"], with75(0.9))).toEqual({ possible: true, grade: 6.7 });
  });

  it("refuses an id that is not in the rule", () => {
    expect(() => neededGrade(rule(), grades({}), ["P9"])).toThrow("P9");
  });
});

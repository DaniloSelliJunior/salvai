import { describe, expect, it } from "vitest";

import { type Grades, computeGrades, round2 } from "@/domain/grading/compute-grades";
import { gradingRuleSchema } from "@/domain/grading/rule";

import { es1Rule, grades, with75 } from "./fixtures";

const rule = (extra: object = {}, second: object = {}) =>
  gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [
      { id: "P1", name: "P1", weight: 0.4 },
      { id: "P2", name: "P2", weight: 0.6, ...second },
    ],
    ...extra,
  });
const codes = (result: { reasons: { code: string }[] }) => result.reasons.map((reason) => reason.code);

describe("averages", () => {
  it("has no average without any grade", () => {
    expect(computeGrades(rule(), { byId: {} })).toEqual({
      partialAverage: null,
      accumulatedPoints: 0,
      coveredWeight: 0,
      finalAverage: null,
      openWeights: null,
      status: "in_progress",
      reasons: [{ code: "no_grades", message: "Nenhuma avaliação tem nota ainda." }],
      pendingMinimums: [],
      components: [
        { id: "P1", grade: null, covered: 0, used: [], dropped: 0 },
        { id: "P2", grade: null, covered: 0, used: [], dropped: 0 },
      ],
      pendingIds: ["P1", "P2"],
    });
  });

  it("counts only what has a grade in the partial average, and zero is a grade", () => {
    expect(computeGrades(rule(), grades({ P1: 8 }))).toMatchObject({
      partialAverage: 8,
      accumulatedPoints: 3.2,
      coveredWeight: 0.4,
      finalAverage: null,
      status: "in_progress",
    });
    expect(computeGrades(rule(), grades({ P1: 0 })).partialAverage).toBe(0);
  });

  it("passes or fails with everything graded", () => {
    expect(computeGrades(rule(), grades({ P1: 8, P2: 5 }))).toMatchObject({ finalAverage: 6.2, status: "passed" });
    const failed = computeGrades(rule(), grades({ P1: 5, P2: 5 }));
    expect(failed).toMatchObject({ finalAverage: 5, status: "failed" });
    expect(failed.reasons).toEqual([{ code: "average_below_passing", message: "Média final 5,0, abaixo de 6,0." }]);
  });

  it("converts a grade with its own maximum to the scale of the rule", () => {
    const result = computeGrades(rule(), { byId: { P1: { grade: 4, maxGrade: 5 }, P2: { grade: 60, maxGrade: 100 } } });
    expect(result.finalAverage).toBe(6.8);
  });

  it("does not fail a 6 by floating point", () => {
    const thirds = gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [0.1, 0.2, 0.7].map((weight, index) => ({ id: `P${index}`, name: `P${index}`, weight, minimumGrade: 6 })),
    });
    expect(computeGrades(thirds, grades({ P0: 5.999999, P1: 6, P2: 5.999999 }))).toMatchObject({ finalAverage: 6, status: "passed" });
    expect(round2(1.005)).toBe(1.01);
    expect(round2(5.994)).toBe(5.99);
  });

  it("warns about weights that pass 100% and keeps the proportion", () => {
    const result = computeGrades(
      gradingRuleSchema.parse({
        version: 1,
        passingGrade: 6,
        components: [
          { id: "P1", name: "P1", weight: 0.3 },
          { id: "P2", name: "P2", weight: 0.9 },
        ],
      }),
      grades({ P1: 10, P2: 6 }),
    );
    expect(result).toMatchObject({ finalAverage: 7, accumulatedPoints: 8.4, coveredWeight: 1.2, status: "passed" });
    expect(result.reasons[0]).toMatchObject({ code: "weights_sum", message: expect.stringContaining("somam 120%") });
  });

  it("points out a grade that is not in the rule", () => {
    expect(codes(computeGrades(rule(), grades({ P1: 8, P2: 8, T9: 3 })))).toEqual(["grade_not_in_rule"]);
  });
});

describe("components with items", () => {
  const group = (component: object) =>
    gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [
        { id: "P1", name: "P1", weight: 0.5 },
        { id: "G", name: "Grupo", weight: 0.5, ...component },
      ],
    });
  const items = [{ id: "A" }, { id: "B" }, { id: "C" }];

  it("drops the lowest grade of the group", () => {
    const result = computeGrades(group({ items, dropLowest: 1 }), grades({ P1: 6, A: 2, B: 8, C: 6 }));
    expect(result.finalAverage).toBe(6.5); // P1 6 and (8 + 6) / 2 = 7
  });

  it("always keeps one grade while the group is not complete", () => {
    const result = computeGrades(group({ items, dropLowest: 1 }), grades({ A: 4 }));
    expect(result).toMatchObject({ partialAverage: 4, coveredWeight: 0.25, finalAverage: null });
  });

  it("weighs the items only inside the component", () => {
    const weighted = group({
      aggregation: "weighted",
      items: [
        { id: "A", weight: 0.2 },
        { id: "B", weight: 0.8 },
      ],
    });
    expect(computeGrades(weighted, grades({ P1: 5, A: 10, B: 5 })).finalAverage).toBe(5.5); // project 6
    expect(computeGrades(weighted, grades({ A: 10 }))).toMatchObject({ partialAverage: 10, accumulatedPoints: 1, coveredWeight: 0.1 });
  });

  it("warns about item weights that do not add up to 100%", () => {
    const weighted = group({
      aggregation: "weighted",
      items: [
        { id: "A", weight: 1 },
        { id: "B", weight: 3 },
      ],
    });
    const result = computeGrades(weighted, grades({ P1: 6, A: 2, B: 6 }));
    expect(result.finalAverage).toBe(5.5); // project (2 + 18) / 4 = 5
    expect(result.reasons[0]).toMatchObject({ code: "item_weights_sum", componentId: "G" });
  });
});

describe("substitute exam", () => {
  const missed = rule({ substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"], requiresDocument: true } });
  const lowest = rule({ substituteExam: { mode: "replaces_lowest", componentIds: ["P1", "P2"] } });

  it("replaces_missed takes the place of the missed exam", () => {
    const result = computeGrades(missed, { byId: { P1: { grade: null, missed: true }, P2: { grade: 6 } }, substitute: { grade: 9 } });
    expect(result).toMatchObject({ finalAverage: 7.2, status: "passed" });
    expect(result.reasons).toEqual([
      { code: "substitute_used", componentId: "P1", message: "A substitutiva entrou no lugar de P1." },
    ]);
  });

  it("replaces_missed never replaces a low grade", () => {
    const result = computeGrades(missed, { ...grades({ P1: 1, P2: 6 }), substitute: { grade: 10 } });
    expect(result).toMatchObject({ finalAverage: 4, status: "failed" });
    expect(codes(result)).toContain("substitute_ignored");
  });

  it("a missed exam waits for the substitute, with the document in the message", () => {
    const result = computeGrades(missed, { byId: { P1: { grade: null, missed: true }, P2: { grade: 7 } } });
    expect(result).toMatchObject({ partialAverage: 7, finalAverage: null, status: "in_progress" });
    expect(result.reasons[0]).toMatchObject({ code: "awaiting_substitute", message: expect.stringContaining("documento") });
  });

  it("covers one missed exam; the other counts as zero", () => {
    const result = computeGrades(missed, {
      byId: { P1: { grade: null, missed: true }, P2: { grade: null, missed: true } },
      substitute: { grade: 10 },
    });
    expect(result).toMatchObject({ finalAverage: 4, status: "failed" });
    expect(codes(result)).toContain("missed_counts_zero");
  });

  it("a missed exam without a substitute in the rule is zero", () => {
    expect(computeGrades(rule(), { byId: { P1: { grade: null, missed: true }, P2: { grade: 10 } } }).finalAverage).toBe(6);
  });

  it("replaces_lowest takes the place of the lowest grade", () => {
    const result = computeGrades(lowest, { ...grades({ P1: 7, P2: 3 }), substitute: { grade: 8 } });
    expect(result).toMatchObject({ finalAverage: 7.6, status: "passed" });
    expect(result.reasons[0]).toMatchObject({ code: "substitute_used", componentId: "P2" });
  });

  it("a lower or equal substitute keeps the higher grade", () => {
    for (const grade of [2, 3]) {
      const result = computeGrades(lowest, { ...grades({ P1: 7, P2: 3 }), substitute: { grade } });
      expect(result).toMatchObject({ finalAverage: 4.6, status: "failed" });
      expect(result.reasons[0]).toMatchObject({ code: "substitute_not_higher", componentId: "P2" });
    }
  });

  it("onlyIfHigher: false replaces it even when lower", () => {
    const always = rule({ substituteExam: { mode: "replaces_lowest", componentIds: ["P1", "P2"], onlyIfHigher: false } });
    const result = computeGrades(always, { ...grades({ P1: 7, P2: 3 }), substitute: { grade: 2 } });
    expect(result.finalAverage).toBe(4);
    expect(codes(result)).toContain("substitute_used");
  });

  describe("replaces_missed_or_lowest", () => {
    const substituteExam = { mode: "replaces_missed_or_lowest", componentIds: ["P1", "P2"] };
    const either = rule({ substituteExam });
    const taken = (byId: Grades["byId"], grade: number) => ({ byId, substitute: { grade } });

    it("with a missed exam, does exactly what replaces_missed does, even below the other grade", () => {
      const input = taken({ P1: { grade: null, missed: true }, P2: { grade: 8 } }, 5);
      const onlyMissed = rule({ substituteExam: { ...substituteExam, mode: "replaces_missed" } });
      expect(computeGrades(either, input)).toEqual(computeGrades(onlyMissed, input));
      expect(computeGrades(either, input).reasons.map((reason) => reason.code)).toContain("substitute_used");
      const waiting = computeGrades(either, { byId: input.byId });
      expect(waiting.pendingIds).toContain("P1");
      expect(waiting).toEqual(computeGrades(onlyMissed, { byId: input.byId }));
    });

    it("without a missed exam, does exactly what replaces_lowest does", () => {
      for (const grade of [9, 4, 2]) {
        const input = taken({ P1: { grade: 4 }, P2: { grade: 8 } }, grade);
        expect(computeGrades(either, input)).toEqual(computeGrades(lowest, input));
      }
    });

    it("with two missed, covers the first; the lowest grade is not replaced too", () => {
      const input = taken({ P1: { grade: null, missed: true }, P2: { grade: null, missed: true } }, 7);
      const codes = computeGrades(either, input).reasons.map((reason) => [reason.code, reason.componentId]);
      expect(codes).toContainEqual(["substitute_used", "P1"]);
      expect(codes).toContainEqual(["missed_counts_zero", "P2"]);
    });

    it("onlyIfHigher holds for the lowest grade, and false replaces it anyway", () => {
      const input = taken({ P1: { grade: 4 }, P2: { grade: 8 } }, 2);
      expect(computeGrades(either, input).reasons.map((reason) => reason.code)).toContain("substitute_not_higher");
      const always = rule({ substituteExam: { ...substituteExam, onlyIfHigher: false } });
      expect(computeGrades(always, input).reasons.map((reason) => reason.code)).toContain("substitute_used");
    });

    it("at risk while the substitute can still replace the lowest, failed once it was used", () => {
      const byId = { P1: { grade: 2 }, P2: { grade: 6 } };
      expect(computeGrades(either, { byId }).status).toBe("at_risk");
      expect(computeGrades(either, taken(byId, 1)).status).toBe("failed");
    });
  });

  it("a failing final average is at risk while the substitute can still fix it", () => {
    expect(computeGrades(lowest, grades({ P1: 7, P2: 3 })).status).toBe("at_risk");
    // Even a 10 in place of the P1 gives 4.6.
    expect(computeGrades(lowest, grades({ P1: 0, P2: 1 })).status).toBe("failed");
  });
});

describe("minimum grade", () => {
  const complementary = { ifAverageBetween: [5, 6], onPass: { setAverageTo: 6 }, onFail: "keep" };
  const min = { minimumGrade: 4 };

  it("without a grade: in progress, and the minimum is pending", () => {
    expect(computeGrades(rule({}, min), grades({ P1: 9 }))).toMatchObject({
      status: "in_progress",
      pendingMinimums: [{ componentId: "P2", minimum: 4 }],
    });
  });

  it("below the minimum with nothing left: failed_minimum, and the average is still calculated", () => {
    const result = computeGrades(rule({}, min), grades({ P1: 10, P2: 3.5 }));
    expect(result).toMatchObject({ finalAverage: 6.1, status: "failed_minimum", pendingMinimums: [] });
    expect(result.reasons).toEqual([
      { code: "below_minimum", componentId: "P2", message: "P2: nota 3,5, abaixo do mínimo de 4,0." },
    ]);
  });

  it("below the minimum with a substitute that can fix it: at_risk, also before the last grade", () => {
    const withSubstitute = rule({ substituteExam: { mode: "replaces_lowest", componentIds: ["P2"] } }, min);
    for (const byId of [{ P1: 10, P2: 3.5 }, { P1: null, P2: 3.5 }]) {
      const result = computeGrades(withSubstitute, grades(byId));
      expect(result.status).toBe("at_risk");
      expect(codes(result)).toEqual(["below_minimum", "can_recover"]);
    }
  });

  it("a substitute only for missed exams does not fix a low grade", () => {
    const withSubstitute = rule({ substituteExam: { mode: "replaces_missed", componentIds: ["P2"] } }, min);
    expect(computeGrades(withSubstitute, grades({ P1: 10, P2: 3.5 })).status).toBe("failed_minimum");
  });

  it("the complementary fixes it only inside its range", () => {
    const withComplementary = rule({ complementary }, min);
    expect(computeGrades(withComplementary, grades({ P1: 9, P2: 3 })).status).toBe("at_risk"); // 5.4
    expect(computeGrades(withComplementary, grades({ P1: 10, P2: 3.9 })).status).toBe("failed_minimum"); // 6.34
    expect(computeGrades(withComplementary, { ...grades({ P1: 9, P2: 3 }), complementary: { grade: 7 } })).toMatchObject({
      finalAverage: 6,
      status: "passed",
    });
  });

  it("exactly the minimum is enough", () => {
    expect(computeGrades(rule({}, min), grades({ P1: 10, P2: 4 })).status).toBe("passed");
  });
});

describe("complementary exam", () => {
  // No minimum for the course: only the condition of the complementary.
  const only = (attended: number) => ({ attended, minimum: null });
  const complementary = {
    ifAverageBetween: [5, 6],
    minimumAttendance: 0.75,
    onPass: { setAverageTo: 6 },
    onFail: "keep",
  };
  const withIt = rule({ complementary });
  const five = grades({ P1: 5.5, P2: 5.5 });

  it("before it: at risk inside the range, failed below it or without attendance", () => {
    expect(computeGrades(withIt, five, only(0.8)).status).toBe("at_risk");
    expect(computeGrades(withIt, grades({ P1: 5, P2: 5 }), only(0.75)).status).toBe("at_risk");
    expect(computeGrades(withIt, grades({ P1: 4.9, P2: 4.9 }), only(0.8)).status).toBe("failed");
    expect(computeGrades(withIt, five, only(0.7)).status).toBe("failed");
  });

  it("6 or more takes the average to 6, never above", () => {
    for (const grade of [6, 10])
      expect(computeGrades(withIt, { ...five, complementary: { grade } }, only(0.8))).toMatchObject({ finalAverage: 6, status: "passed" });
  });

  it("below 6 keeps the average it had", () => {
    for (const grade of [0, 5.9])
      expect(computeGrades(withIt, { ...five, complementary: { grade } }, only(0.8))).toMatchObject({ finalAverage: 5.5, status: "failed" });
  });

  it("is ignored outside the range, without attendance or without the rule", () => {
    const passed = computeGrades(withIt, { ...grades({ P1: 8, P2: 8 }), complementary: { grade: 6 } }, only(0.8));
    expect(passed).toMatchObject({ finalAverage: 8, status: "passed" });
    expect(codes(passed)).toEqual(["complementary_ignored"]);
    expect(computeGrades(withIt, { ...five, complementary: { grade: 9 } }, only(0.7)).finalAverage).toBe(5.5);
    expect(computeGrades(rule(), { ...five, complementary: { grade: 9 } }).finalAverage).toBe(5.5);
  });

  it("says when the attendance is not known", () => {
    expect(codes(computeGrades(withIt, five))).toContain("attendance_unknown");
    expect(codes(computeGrades(rule(), five, with75(null)))).toContain("attendance_unknown");
    expect(codes(computeGrades(rule(), five))).not.toContain("attendance_unknown");
  });
});

describe("the real rule of ES1", () => {
  const all: Grades = grades({ P1: 6, P2: 7, S1: 10, S2: 5, AP1: 2, AP2: 8, AP3: 6 });

  it("nested weights, dropped grade and attendance together", () => {
    // P1 6 x 0.3 + P2 7 x 0.3 + project (10 x 0.4 + 5 x 0.6 = 7) x 0.3 + APs 7 x 0.1
    expect(computeGrades(es1Rule, all, with75(0.8))).toMatchObject({ finalAverage: 6.7, status: "passed", reasons: [] });
  });

  it("a good average with low attendance fails", () => {
    const result = computeGrades(es1Rule, all, with75(0.74));
    expect(result).toMatchObject({ finalAverage: 6.7, status: "failed_attendance" });
    expect(codes(result)).toEqual(["attendance_below_minimum"]);
  });

  it("the minimum attendance comes from outside: another course, another limit", () => {
    expect(computeGrades(es1Rule, all, { attended: 0.74, minimum: 0.7 }).status).toBe("passed");
    expect(computeGrades(es1Rule, all, { attended: 0.5, minimum: null }).status).toBe("passed");
  });

  it("the substitute only for the missed exam", () => {
    const result = computeGrades(es1Rule, { byId: { ...all.byId, P2: { grade: null, missed: true } }, substitute: { grade: 5 } }, with75(0.8));
    expect(result).toMatchObject({ finalAverage: 6.1, status: "passed" });
  });

  it("the complementary at 6 and below 6", () => {
    const low: Grades = { byId: { ...all.byId, P1: { grade: 2 } } }; // 5.5
    expect(computeGrades(es1Rule, low, with75(0.8))).toMatchObject({ finalAverage: 5.5, status: "at_risk" });
    expect(computeGrades(es1Rule, { ...low, complementary: { grade: 6 } }, with75(0.8))).toMatchObject({ finalAverage: 6, status: "passed" });
    expect(computeGrades(es1Rule, { ...low, complementary: { grade: 4 } }, with75(0.8))).toMatchObject({ finalAverage: 5.5, status: "failed" });
  });
});

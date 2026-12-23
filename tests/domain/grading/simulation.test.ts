import { describe, expect, it } from "vitest";
import type { AttendanceInput } from "@/domain/grading/compute-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { type ViewAssessment, buildGradesView } from "@/domain/grading/grades-view";
import { type GradingRule, gradingRuleSchema } from "@/domain/grading/rule";
import { applySimulation, simulationVerdict, startSimulation } from "@/domain/grading/simulation";
import { es1Rule } from "./fixtures";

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
const substitute = (values: Partial<ViewAssessment> = {}) => assessment("Sub", { role: "substitute", ruleKey: null, ...values });

const makeRule = (extra: object = {}) =>
  gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [
      { id: "P1", name: "P1", weight: 0.5 },
      { id: "P2", name: "P2", weight: 0.5 },
    ],
    ...extra,
  });
const recovery = { complementary: { ifAverageBetween: [3, 5.99], onPass: { setAverageTo: 6 }, onFail: "keep" } };
const SUB = "simulated-exam:substitute";
const REC = "simulated-exam:complementary";

const fieldIds = (rule: GradingRule | null, assessments: ViewAssessment[], isDefaultRule = false) =>
  startSimulation({ rule, assessments, isDefaultRule }).fields.map((field) => field.id);

function run(rule: GradingRule, list: ViewAssessment[], typed: Record<string, string>, isDefaultRule = false, attendance?: AttendanceInput) {
  const { assessments, errors } = applySimulation(startSimulation({ rule, assessments: list, isDefaultRule }), typed);
  const summary = buildGradesView(rule, assessments, isDefaultRule, attendance).summary!;
  return { errors, summary, verdict: simulationVerdict(summary) };
}

describe("fields", () => {
  it("without a rule there is nothing to try", () => {
    expect(fieldIds(null, [assessment("P1")], true)).toEqual([]);
  });

  it("the default rule: only what has a weight and no grade", () => {
    const list = [
      assessment("a", { ruleKey: null, weight: 0.5, grade: 7 }),
      assessment("b", { ruleKey: null, weight: 0.3 }),
      assessment("c", { ruleKey: null }),
      assessment("d", { ruleKey: null, weight: 0.2, missed: true }),
      // A substitute left from a rule that cannot be read any more.
      substitute(),
    ];
    const rule = defaultGradingRule(list.filter((a) => a.role === "regular"))!;
    expect(fieldIds(rule, list, true)).toEqual(["b"]);
  });

  it("a saved rule: not what it does not cite, and a stand-in for a part without an assessment", () => {
    const list = [assessment("x1", { ruleKey: "P1" }), assessment("other", { ruleKey: null, weight: 0.4 })];
    const { fields, assessments } = startSimulation({ rule: makeRule(), assessments: list, isDefaultRule: false });
    expect(fields).toEqual([
      { id: "x1", max: 10, registered: true },
      { id: "simulated:P2", max: 10, registered: false },
    ]);
    expect(assessments.at(-1)).toMatchObject({ name: "P2", ruleKey: "P2", role: "regular", grade: null });
  });

  it("the substitute and the recovery of the rule, registered or not, until they have a grade", () => {
    const rule = makeRule({ ...recovery, substituteExam: { mode: "replaces_lowest", componentIds: ["P1"] } });
    const graded = [assessment("P1", { grade: 5 }), assessment("P2", { grade: 5 })];
    expect(startSimulation({ rule, assessments: graded, isDefaultRule: false }).fields).toEqual([
      { id: SUB, max: 10, registered: false },
      { id: REC, max: 10, registered: false },
    ]);
    // It kept the "missed" mark from when it was a regular exam.
    expect(fieldIds(rule, [...graded, substitute({ missed: true, maxGrade: 20 })])).toEqual(["Sub", REC]);
    expect(fieldIds(rule, [...graded, substitute({ grade: 3 })])).toEqual([REC]);
    // An exam the rule does not have gets no field.
    expect(fieldIds(makeRule(), [...graded, substitute()])).toEqual([]);
  });

  it("everything graded: nothing to try", () => {
    expect(fieldIds(makeRule(), [assessment("P1", { grade: 5 }), assessment("P2", { grade: 5 })])).toEqual([]);
  });
});

describe("typed grades", () => {
  const two = [assessment("P1", { grade: 4 }), assessment("P2")];

  it("closes the average with the typed grade, with a comma or a point", () => {
    expect(run(makeRule(), two, { P2: "8,5" }).summary).toMatchObject({ complete: true, averageText: "6,3", status: "passed" });
    expect(run(makeRule(), two, { P2: "8.5" }).verdict).toBe("Você passaria");
    expect(run(makeRule(), two, { P2: "7" }).verdict).toBe("Você não passaria");
  });

  it("the default rule goes through the same path", () => {
    const list = [assessment("a", { ruleKey: null, weight: 0.5, grade: 4 }), assessment("b", { ruleKey: null, weight: 0.5 })];
    expect(run(defaultGradingRule(list)!, list, { b: "9" }, true).summary).toMatchObject({ averageText: "6,5", status: "passed" });
  });

  it("an empty field is no grade, and says nothing about passing", () => {
    const { summary, verdict, errors } = run(makeRule(), two, { P2: "  " });
    expect(summary).toMatchObject({ complete: false, averageText: "4,0" });
    expect([verdict, errors]).toEqual([null, {}]);
  });

  it.each(["11", "-1", "dez", "7,5,", "1e1", ","])("%j is refused and does not count", (text) => {
    const { summary, errors } = run(makeRule(), two, { P2: text });
    expect(errors).toEqual({ P2: "Use um número de 0 a 10." });
    expect(summary).toMatchObject({ complete: false, averageText: "4,0" });
  });

  it("halfway through a decimal is still the whole number", () => {
    expect(run(makeRule(), two, { P2: "8," })).toMatchObject({ errors: {}, summary: { averageText: "6,0" } });
  });

  it("respects the maximum of the assessment", () => {
    const list = [assessment("P1", { grade: 4 }), assessment("P2", { maxGrade: 20 })];
    expect(run(makeRule(), list, { P2: "18" })).toMatchObject({ errors: {}, summary: { averageText: "6,5" } });
    expect(run(makeRule(), list, { P2: "21" }).errors).toEqual({ P2: "Use um número de 0 a 20." });
  });

  it("a real grade cannot be changed", () => {
    expect(run(makeRule(), two, { P1: "10", P2: "4" }).summary.averageText).toBe("4,0");
  });

  it("a part without an assessment counts", () => {
    expect(run(makeRule(), [assessment("P1", { grade: 4 })], { "simulated:P2": "9" }).summary.averageText).toBe("6,5");
  });

  it("a group drops the lowest grade, real or simulated", () => {
    const rule = gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [{ id: "L", name: "Listas", weight: 1, dropLowest: 1, items: [{ id: "L1" }, { id: "L2" }, { id: "L3" }] }],
    });
    const list = [assessment("L1", { grade: 2 }), assessment("L2")];
    expect(fieldIds(rule, list)).toEqual(["L2", "simulated:L3"]);
    expect(run(rule, list, { L2: "7", "simulated:L3": "8" }).summary).toMatchObject({ complete: true, averageText: "7,5" });
    expect(run(rule, list, { L2: "7", "simulated:L3": "1" }).summary.averageText).toBe("4,5");
  });

  it("does not change what it receives", () => {
    const rule = makeRule({ ...recovery, substituteExam: { mode: "replaces_missed", componentIds: ["P1"] } });
    const input = { rule, assessments: [assessment("P1", { missed: true }), assessment("P2")], isDefaultRule: false };
    const before = structuredClone(input);
    const simulation = startSimulation(input);
    const started = structuredClone(simulation);
    applySimulation(simulation, { P2: "8", [SUB]: "9", [REC]: "7" });
    expect(input).toEqual(before);
    expect(simulation).toEqual(started);
  });
});

describe("missed exam and substitute", () => {
  const missed = [assessment("P1", { missed: true, grade: 9 }), assessment("P2", { grade: 5 })];

  it.each(["replaces_missed", "replaces_missed_or_lowest"])("%s: the substitute is needed to close the average", (mode) => {
    const rule = makeRule({ substituteExam: { mode, componentIds: ["P1", "P2"] } });
    expect(fieldIds(rule, missed)).toEqual([SUB]);
    const empty = run(rule, missed, {});
    expect(empty.summary.pointsText).toContain("falta a substitutiva de P1");
    expect(empty.verdict).toBeNull();
    expect(run(rule, missed, { [SUB]: "8" })).toMatchObject({ summary: { averageText: "6,5" }, verdict: "Você passaria" });
  });

  it("replaces_lowest: the missed exam is zero, and the substitute takes its place", () => {
    const rule = makeRule({ substituteExam: { mode: "replaces_lowest", componentIds: ["P1", "P2"] } });
    expect(run(rule, missed, {})).toMatchObject({
      summary: { complete: true, averageText: "2,5" },
      verdict: "Você ficaria em risco: ainda haveria recurso",
    });
    expect(run(rule, missed, { [SUB]: "8" }).summary.averageText).toBe("6,5");
  });

  it("replaces_missed without a missed exam: the grade does not enter, and the reason says so", () => {
    const rule = makeRule({ substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"] } });
    const { summary, verdict } = run(rule, [assessment("P1", { grade: 4 }), assessment("P2", { grade: 5 })], { [SUB]: "10" });
    expect(summary.averageText).toBe("4,5");
    expect(summary.explanation).toContain("A nota da substitutiva não entrou");
    expect(verdict).toBe("Você não passaria");
  });
});

describe("recovery", () => {
  const graded = (p1: number, p2: number) => [assessment("P1", { grade: p1 }), assessment("P2", { grade: p2 })];

  it("is not needed to close the average, and can fix it", () => {
    const rule = makeRule(recovery);
    expect(run(rule, graded(5, 5), {}).verdict).toBe("Você ficaria em risco: ainda haveria recurso");
    expect(run(rule, graded(5, 5), { [REC]: "7" })).toMatchObject({ summary: { averageText: "6,0" }, verdict: "Você passaria" });
    expect(run(rule, graded(5, 5), { [REC]: "3" }).verdict).toBe("Você não passaria");
  });

  it("outside the range it does not enter", () => {
    const { summary, verdict } = run(makeRule(recovery), graded(2, 2), { [REC]: "10" });
    expect(summary.averageText).toBe("2,0");
    expect(summary.explanation).toContain("A nota da recuperação não entrou");
    expect(verdict).toBe("Você não passaria");
  });

  it('"quanto preciso" does not say the recovery was left out when it was typed', () => {
    const list = [assessment("P1", { grade: 0 }), assessment("P2")];
    const rule = makeRule(recovery);
    expect(run(rule, list, {}).summary.neededText).toContain("A recuperação não entra nesta conta.");
    expect(run(rule, list, { [REC]: "2" }).summary.neededText).not.toContain("A recuperação não entra");
  });
});

it("below the minimum attendance the verdict is the absence, only with everything graded", () => {
  const attendance = { attended: 0.5, minimum: 0.75 };
  const list = [assessment("P1", { grade: 9 }), assessment("P2")];
  expect(run(makeRule(), list, { P2: "9" }, false, attendance).verdict).toBe("Você reprovaria por falta");
  expect(run(makeRule(), list, {}, false, attendance).verdict).toBeNull();
});

it("a course with nothing registered can try the whole rule", () => {
  expect(startSimulation({ rule: es1Rule, assessments: [], isDefaultRule: false }).fields).toHaveLength(9);
});

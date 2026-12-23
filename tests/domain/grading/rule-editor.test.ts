import { describe, expect, it } from "vitest";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { type GradingRule, gradingRuleSchema } from "@/domain/grading/rule";
import {
  type EditorAssessment,
  type EditorState,
  addComponent,
  attendanceIsStale,
  editorLeaves,
  editorToRule,
  foreignLink,
  initialEditorState,
  linkAssessment,
  linkProblems,
  outsideAssessments,
  removeComponent,
  unlinkItem,
  updateComponent,
  weightsSum,
} from "@/domain/grading/rule-editor";
import { es1Rule } from "./fixtures";

const assessment = (id: string, values: Partial<EditorAssessment> = {}): EditorAssessment => ({
  id,
  name: id.toUpperCase(),
  kind: "exam",
  role: "regular",
  ruleKey: null,
  weight: null,
  date: null,
  ...values,
});

// ids "n1", "n2"... in the order they are asked for
const ids = () => {
  let count = 0;
  return () => `n${++count}`;
};

const start = (rule: GradingRule | null, assessments: EditorAssessment[], isDefaultRule = false) =>
  initialEditorState({ rule, isDefaultRule, assessments });
const save = (state: EditorState, assessments: EditorAssessment[], minimumAttendance: number | null = 0.75) =>
  editorToRule(state, { assessments, minimumAttendance });
function saved(...args: Parameters<typeof save>) {
  const result = save(...args);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result;
}
function errorsOf(...args: Parameters<typeof save>) {
  const result = save(...args);
  if (result.ok) throw new Error("expected errors");
  return result.errors;
}

// P1 and P2 with half of the weight each, from the default rule.
function halves() {
  const list = [assessment("p1"), assessment("p2"), assessment("p3"), assessment("t1", { kind: "assignment" })];
  const rule = defaultGradingRule(list.slice(0, 2).map((a) => ({ ...a, weight: 0.5 })));
  return { list, state: start(rule, list, true) };
}

describe("from the rule to the form and back", () => {
  const es1 = [
    ...["P1", "P2", "S1", "S2", "AP1", "AP2", "AP3"].map((key) => assessment(`a-${key}`, { name: key, ruleKey: key })),
    assessment("sub", { role: "substitute" }),
    assessment("rec", { role: "complementary" }),
  ];

  it("loses nothing of a rule with groups, drop, substitute and recovery", () => {
    const { rule, links } = saved(start(es1Rule, es1), es1);
    const named = es1Rule.components.map((c) => ({ ...c, ...(c.items && { items: c.items.map((i) => ({ ...i, name: i.id })) }) }));
    expect(rule).toEqual({ ...es1Rule, components: named });
    expect(links).toEqual({
      leafLinks: Object.fromEntries(["P1", "P2", "S1", "S2", "AP1", "AP2", "AP3"].map((key) => [key, `a-${key}`])),
      substituteAssessmentId: "sub",
      complementaryAssessmentId: "rec",
    });
    // And a second time gives exactly the same rule.
    expect(saved(start(rule, es1), es1).rule).toEqual(rule);
  });

  it("keeps minimums, broken weights and a part whose assessment was removed", () => {
    const rule = gradingRuleSchema.parse({
      version: 1,
      scale: 20,
      passingGrade: 11.5,
      components: [
        { id: "A", name: "A", weight: 0.07, minimumGrade: 4 },
        { id: "B", name: "B", weight: 0.333333, aggregation: "weighted", items: [{ id: "i1", name: "Um", weight: 0.125 }, { id: "i2", name: "Dois", weight: 0.875 }] },
      ],
    });
    const list = [assessment("one", { name: "Um", ruleKey: "i1" })];
    const state = start(rule, list);
    expect(state).toMatchObject({ scale: "20", passingGrade: "11,5" });
    expect(state.components[0]).toMatchObject({ weight: "7", minimum: "4,0", items: [] });
    expect(state.components[1].items.map((i) => [i.assessmentId, i.name, i.weight])).toEqual([["one", "Um", "12,5"], [null, "Dois", "87,5"]]);
    const result = saved(state, list);
    expect(result.rule).toEqual(rule);
    expect(result.links.leafLinks).toEqual({ i1: "one" });
  });

  it("starts from the default rule with each component linked to its assessment", () => {
    const { list, state } = halves();
    expect(state).toMatchObject({ scale: "10", passingGrade: "6,0", substitute: { on: false }, complementary: { on: false, from: "3,0", to: "5,99", setAverageTo: "6,0" } });
    expect(state.components.map((c) => [c.id, c.name, c.weight, c.items[0].assessmentId])).toEqual([["p1", "P1", "50", "p1"], ["p2", "P2", "50", "p2"]]);
    expect(outsideAssessments(state, list).map((a) => a.name)).toEqual(["P3", "T1"]);
    expect(saved(state, list).links).toEqual({ leafLinks: { p1: "p1", p2: "p2" }, substituteAssessmentId: null, complementaryAssessmentId: null });
  });

  it("without any rule starts empty, and asks for a component", () => {
    const state = start(null, []);
    expect(state.components).toEqual([]);
    expect(errorsOf(state, [])).toEqual({ components: "Adicione pelo menos um componente." });
    expect(Object.keys(errorsOf(addComponent(state, "new"), []))).toEqual(["component:new:name", "component:new:weight"]);
  });

  it("a group with a single item becomes the component itself, also for the substitute", () => {
    const rule = gradingRuleSchema.parse({
      version: 1,
      passingGrade: 6,
      components: [{ id: "G", name: "G", weight: 1, items: [{ id: "only" }] }],
      substituteExam: { mode: "replaces_lowest", componentIds: ["only"] },
    });
    const list = [assessment("x", { ruleKey: "only" })];
    const result = saved(start(rule, list), list);
    expect(result.rule.components[0].items).toBeUndefined();
    expect(result.rule.substituteExam?.componentIds).toEqual(["G"]);
    expect(result.links.leafLinks).toEqual({ G: "x" });
  });
});

describe("linking and unlinking", () => {
  it("one to two: new item ids, and the substitute follows the first; back to one: the component again", () => {
    const { list, state } = halves();
    const chosen: EditorState = { ...state, substitute: { ...state.substitute, on: true, mode: "replaces_lowest", leafIds: ["p1", "p2"] } };
    const two = linkAssessment(chosen, "p2", list[2], ids());
    expect(editorLeaves(two)).toEqual([{ id: "p1", name: "P1" }, { id: "n1", name: "P2" }, { id: "n2", name: "P3" }]);
    const grouped = saved(two, list);
    expect(grouped.rule.components[1]).toEqual({
      id: "p2", name: "P2", weight: 0.5, aggregation: "average",
      items: [{ id: "n1", name: "P2" }, { id: "n2", name: "P3" }],
    });
    expect(grouped.rule.substituteExam?.componentIds).toEqual(["p1", "n1"]);
    expect(grouped.links.leafLinks).toEqual({ p1: "p1", n1: "p2", n2: "p3" });

    const back = saved(unlinkItem(two, "p2", "n2"), list);
    expect(back.rule.components[1]).toEqual({ id: "p2", name: "P2", weight: 0.5, aggregation: "average" });
    expect(back.rule.substituteExam?.componentIds).toEqual(["p1", "p2"]);
    expect(back.links.leafLinks).toEqual({ p1: "p1", p2: "p2" });
    // Removing the first one instead keeps the other linked to the component.
    expect(saved(unlinkItem(two, "p2", "n1"), list).links.leafLinks).toEqual({ p1: "p1", p2: "p3" });
  });

  it("the ids already given do not change with a third assessment", () => {
    const { list, state } = halves();
    const newId = ids();
    const three = linkAssessment(linkAssessment(state, "p2", list[2], newId), "p2", list[3], newId);
    expect(three.components[1].items.map((i) => i.id)).toEqual(["n1", "n2", "n3"]);
    expect(three.components[1].id).toBe("p2");
    expect(outsideAssessments(three, list)).toEqual([]);
  });

  it("removing a component frees its assessments and its place in the substitute", () => {
    const { list, state } = halves();
    const chosen = { ...state, substitute: { ...state.substitute, leafIds: ["p1", "p2"] } };
    const less = removeComponent(chosen, "p1");
    expect(less.substitute.leafIds).toEqual(["p2"]);
    expect(outsideAssessments(less, list).map((a) => a.id)).toEqual(["p1", "p3", "t1"]);
    const empty = unlinkItem(state, "p1", "p1");
    expect(saved(empty, list).links.leafLinks).toEqual({ p2: "p2" });
    expect(saved(empty, list).rule.components).toHaveLength(2);
  });
});

describe("groups", () => {
  const group = (values: object) => {
    const { list, state } = halves();
    const newId = ids();
    const three = linkAssessment(linkAssessment(state, "p2", list[2], newId), "p2", list[3], newId);
    return { list, state: updateComponent(three, "p2", values) };
  };
  const weigh = (state: EditorState, weights: string[]) =>
    updateComponent(state, "p2", { items: state.components[1].items.map((item, i) => ({ ...item, weight: weights[i] })) });

  it("weighted: each item has its weight; average: the weights are left out", () => {
    const { list, state } = group({ aggregation: "weighted" });
    expect(saved(weigh(state, ["20", "30", "50"]), list).rule.components[1].items?.map((i) => i.weight)).toEqual([0.2, 0.3, 0.5]);
    expect(Object.keys(errorsOf(weigh(state, ["20", "", "x"]), list))).toEqual(["item:n2:weight", "item:n3:weight"]);
    const average = updateComponent(weigh(state, ["20", "", "x"]), "p2", { aggregation: "average" });
    expect(saved(average, list).rule.components[1].items?.[0]).toEqual({ id: "n1", name: "P2" });
  });

  it("drops from 1 to all but one", () => {
    const { list, state } = group({ drops: true, dropCount: "2" });
    expect(saved(state, list).rule.components[1].dropLowest).toBe(2);
    for (const dropCount of ["0", "3", "1,5", ""])
      expect(errorsOf(updateComponent(state, "p2", { dropCount }), list)).toEqual({ "component:p2:drop": "Informe um número inteiro de 1 a 2." });
    expect(saved(updateComponent(state, "p2", { drops: false }), list).rule.components[1].dropLowest).toBeUndefined();
  });
});

it("sums the weights without floating point tails, ignoring what is not a number", () => {
  const { state } = halves();
  const sum = (...weights: string[]) => weightsSum({ ...state, components: weights.map((weight, i) => ({ ...state.components[0], id: `${i}`, weight })) });
  expect(sum("50", "50")).toEqual({ percent: 100, complete: true });
  expect(sum("33,3", "33,3", "33,4")).toEqual({ percent: 100, complete: true });
  expect(sum("30", "x", "")).toEqual({ percent: 30, complete: false });
});

describe("substitute and recovery", () => {
  const withSubstitute = (state: EditorState, values: object): EditorState => ({ ...state, substitute: { ...state.substitute, on: true, ...values } });
  const withRecovery = (state: EditorState, values: object = {}): EditorState => ({ ...state, complementary: { ...state.complementary, on: true, ...values } });

  it.each(["replaces_missed", "replaces_lowest", "replaces_missed_or_lowest"] as const)("saves the mode %s, always only if higher", (mode) => {
    const { list, state } = halves();
    const { rule, links } = saved(withSubstitute(state, { mode, leafIds: ["p1"], assessmentId: "p3", requiresDocument: true }), list);
    expect(rule.substituteExam).toEqual({ mode, componentIds: ["p1"], requiresDocument: true, onlyIfHigher: true });
    expect(links.substituteAssessmentId).toBe("p3");
  });

  it("asks for the mode and for at least one component", () => {
    const { list, state } = halves();
    expect(errorsOf(withSubstitute(state, {}), list)).toEqual({
      "substitute.mode": "Escolha no lugar de que nota ela vale.",
      "substitute.leaves": "Escolha pelo menos um componente.",
    });
  });

  it("saves the recovery, with the attendance of the course only when required", () => {
    const { list, state } = halves();
    const plain = saved(withRecovery(state), list);
    expect(plain.rule.complementary).toEqual({ ifAverageBetween: [3, 5.99], onPass: { setAverageTo: 6 }, onFail: "keep" });
    expect(plain.links.complementaryAssessmentId).toBeNull();
    const required = withRecovery(state, { requiresAttendance: true });
    expect(saved(required, list, 0.7).rule.complementary?.minimumAttendance).toBe(0.7);
    expect(errorsOf(required, list, null)).toEqual({ "complementary.attendance": "Defina a presença mínima na aba Presença para usar isto." });
  });

  it("knows when the attendance of the rule is not the one of the course any more", () => {
    const state = start(es1Rule, []);
    expect(attendanceIsStale(state, 0.75)).toBe(false);
    expect(attendanceIsStale(state, 0.7)).toBe(true);
    expect(attendanceIsStale(halves().state, 0.7)).toBe(false);
  });

  it("turned off, leaves the rule and the link", () => {
    const { list, state } = halves();
    const { rule, links } = saved({ ...state, substitute: { ...state.substitute, assessmentId: "p3", leafIds: ["p1"] } }, list);
    expect(rule.substituteExam).toBeUndefined();
    expect(links.substituteAssessmentId).toBeNull();
  });

  it("refuses the inverted range and values above the scale", () => {
    const { list, state } = halves();
    expect(errorsOf(withRecovery(state, { from: "6", to: "5" }), list)["complementary.range"]).toContain("invertida");
    expect(errorsOf(withRecovery(state, { to: "11", setAverageTo: "12" }), list)).toEqual({
      "complementary.range": "Use um número de 0 a 10.",
      "complementary.setAverageTo": "Use um número de 0 a 10.",
    });
  });

  it("refuses an exam used twice, and what is not an exam", () => {
    const { list, state } = halves();
    const base = { mode: "replaces_lowest", leafIds: ["p1"] };
    expect(errorsOf(withSubstitute(state, { ...base, assessmentId: "p2" }), list)).toEqual({
      "substitute.assessment": '"P2" já está ligada a um componente da média.',
    });
    expect(errorsOf(withRecovery(state, { assessmentId: "t1" }), list)).toEqual({ "complementary.assessment": "A recuperação precisa ser uma prova." });
    expect(errorsOf(withRecovery(withSubstitute(state, { ...base, assessmentId: "p3" }), { assessmentId: "p3" }), list)).toEqual({
      "complementary.assessment": "A mesma prova não pode ser a substitutiva e a recuperação.",
    });
  });
});

describe("errors on the field", () => {
  it("weights, minimum, name and the general values", () => {
    const { list, state } = halves();
    const component = (values: object) => errorsOf(updateComponent(state, "p1", values), list);
    for (const weight of ["", "abc", "0", "101", "-5"])
      expect(component({ weight })).toEqual({ "component:p1:weight": "Informe o peso em %, maior que 0 e até 100 (ex.: 30)." });
    expect(component({ minimum: "11" })).toEqual({ "component:p1:minimum": "A nota mínima não pode passar de 10." });
    expect(component({ minimum: "x" })).toHaveProperty(["component:p1:minimum"]);
    expect(component({ name: "  " })).toEqual({ "component:p1:name": "Informe o nome do componente." });
    expect(component({ name: "a".repeat(81) })).toHaveProperty(["component:p1:name"]);
    expect(errorsOf({ ...state, scale: "0" }, list)).toEqual({ scale: "Informe a nota máxima, maior que 0 (ex.: 10)." });
    expect(errorsOf({ ...state, passingGrade: "12" }, list)).toEqual({ passingGrade: "Use um número de 0 a 10." });
  });

  it("the sum of the weights is not an error", () => {
    const { list, state } = halves();
    expect(save(updateComponent(state, "p1", { weight: "10" }), list).ok).toBe(true);
  });

  it("an assessment linked twice", () => {
    const { list, state } = halves();
    const twice = linkAssessment(state, "p1", list[1], ids());
    expect(errorsOf(twice, list)).toEqual({ "component:p2:links": '"P2" está ligada mais de uma vez na regra.' });
  });

  it("the limit of components comes from the schema, in Portuguese", () => {
    const { list, state } = halves();
    const many = Array.from({ length: 41 }, (_, i) => ({ ...state.components[0], id: `c${i}`, items: [] }));
    expect(errorsOf({ ...state, components: many }, list)).toEqual({ components: "A regra aceita até 40 componentes." });
  });
});

describe("links the editor would never send", () => {
  const none = { leafLinks: {}, substituteAssessmentId: null, complementaryAssessmentId: null };
  it("a leaf that is not in the rule, a role the rule does not have, an unknown assessment", () => {
    const { rule } = saved(halves().state, halves().list);
    expect(foreignLink(rule, none)).toBeNull();
    expect(foreignLink(rule, { ...none, leafLinks: { ghost: "p1" } })).toContain("não existe na regra");
    expect(foreignLink(rule, { ...none, substituteAssessmentId: "p1" })).toContain("não prevê");
    expect(linkProblems(rule.components, { ...none, leafLinks: { p1: "other" } }, halves().list)).toEqual([
      { field: "component:p1:links", message: "Uma avaliação ligada não é desta disciplina. Recarregue a página." },
    ]);
  });
});

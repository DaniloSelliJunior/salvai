import { describe, expect, it } from "vitest";
import { type GradingRuleResponse, gradingRuleResponseSchema } from "@/ai/grading-rule";
import type { GradingRule } from "@/domain/grading/rule";
import { type EditorAssessment, editorToRule, initialEditorState, linkAssessment, updateComponent, weightsSum } from "@/domain/grading/rule-editor";
import { proposalToEditor, remainingFlags } from "@/domain/grading/rule-proposal";
import { es1Rule } from "./fixtures";

const assessment = (name: string, values: Partial<EditorAssessment> = {}): EditorAssessment => ({
  id: name.toLowerCase().replaceAll(" ", "-"),
  name,
  kind: "exam",
  role: "regular",
  ruleKey: null,
  weight: null,
  date: null,
  ...values,
});
const ids = () => {
  let count = 0;
  return () => `n${++count}`;
};
type Input = { [K in keyof GradingRuleResponse]?: unknown };
const response = (input: Input) => gradingRuleResponseSchema.parse({ components: [], ...input });

function propose(
  input: Input,
  { assessments = [], minimumAttendance = 0.75, rule = null }: { assessments?: EditorAssessment[]; minimumAttendance?: number | null; rule?: GradingRule | null } = {},
) {
  const base = initialEditorState({ rule, isDefaultRule: rule === null, assessments });
  return { base, ...proposalToEditor({ response: response(input), assessments, minimumAttendance, base, newId: ids() }) };
}
// The first component, with its flags by field.
function one(component: object, assessments: EditorAssessment[] = [assessment("P1")]) {
  const { state, flags } = propose({ components: [{ name: "P1", weightText: "30%", ...component }] }, { assessments });
  const [first] = state.components;
  const own = (field: string) => flags[`component:${first.id}:${field}`];
  return { component: first, own, flags, state };
}

describe("scale and passing grade", () => {
  it("takes what it can read, without a flag", () => {
    const { state, flags } = propose({ scaleText: "0 a 100", passingText: "média 60" });
    expect([state.scale, state.passingGrade]).toEqual(["100", "60,0"]);
    expect(flags).toEqual({});
  });

  it("keeps the value on the screen, with a flag, when it cannot", () => {
    const { state, flags } = propose({ scaleText: "conceito A a E", passingText: "60%" });
    expect([state.scale, state.passingGrade]).toEqual(["10", "6,0"]);
    expect(flags.scale).toBe('O plano diz "conceito A a E". Digite a nota máxima.');
    expect(flags.passingGrade).toBe('O plano diz "60%". Digite a média para aprovar.');
  });

  it("flags them when the plan does not say", () => {
    expect(propose({}).flags).toEqual({ scale: "O plano não diz a nota máxima.", passingGrade: "O plano não diz a média para aprovar." });
  });
});

describe("a component", () => {
  it("reads the weight, the minimum and links the assessment with the same name", () => {
    const { component, own } = one({ name: "p1 ", weightText: "0,3", minimumText: "nota mínima 4,0" });
    expect(component).toMatchObject({ name: "p1", weight: "30", minimum: "4,0" });
    expect(component.items.map((item) => item.assessmentId)).toEqual(["p1"]);
    expect(["name", "weight", "minimum", "links", "drop", "aggregation"].map(own)).toEqual(Array(6).fill(undefined));
  });

  it.each([
    ["3", 'O plano diz "3". Digite o peso em %.'],
    ["um terço", 'O plano diz "um terço". Digite o peso em %.'],
    ["120%", 'O plano diz "120%". Digite o peso em %.'],
    [null, "O plano não diz o peso."],
  ])("leaves the weight %j empty, with a flag", (weightText, flag) => {
    const { component, own } = one({ weightText });
    expect(component.weight).toBe("");
    expect(own("weight")).toBe(flag);
  });

  it("flags a minimum it cannot read, and a missing one is no minimum", () => {
    const { component, own } = one({ minimumText: "metade" });
    expect(component.minimum).toBe("");
    expect(own("minimum")).toBe('O plano diz "metade". Digite a nota mínima.');
    expect(one({}).own("minimum")).toBeUndefined();
  });

  it("flags a name written twice", () => {
    const { state, flags } = propose({ components: [{ name: "Prova" }, { name: "PROVA" }] });
    expect(flags[`component:${state.components[1].id}:name`]).toBe("Este nome aparece mais de uma vez na regra.");
    expect(flags[`component:${state.components[0].id}:name`]).toBeUndefined();
  });
});

describe("the links", () => {
  it("only points to the assessments with a similar name", () => {
    const lists = [assessment("Lista 1"), assessment("Lista 2"), assessment("P1")];
    const { component, own } = one({ name: "Listas" }, lists);
    expect(component.items).toEqual([]);
    expect(own("links")).toBe("2 avaliações parecem ser deste componente (Lista 1, Lista 2).");
    expect(own("aggregation")).toBe("O plano não diz como as notas do grupo entram. Ficou média simples.");
    expect(one({ name: "Trabalho" }, [assessment("Trabalho em grupo")]).own("links")).toBe(
      "1 avaliação parece ser deste componente (Trabalho em grupo).",
    );
    expect(one({ name: "Avaliações práticas" }, [assessment("Avaliação prática 1")]).own("links")).toContain("1 avaliação parece");
  });

  it("does not take P10 for a part of P1", () => {
    expect(one({ name: "P1" }, [assessment("P10")]).own("links")).toBe("Nenhuma avaliação com este nome.");
  });

  it("never links the same assessment twice", () => {
    const { state, flags } = propose({ components: [{ name: "P1" }, { name: "P1" }] }, { assessments: [assessment("P1")] });
    expect(state.components.map((c) => c.items.length)).toEqual([1, 0]);
    expect(flags[`component:${state.components[1].id}:links`]).toBe("Nenhuma avaliação com este nome.");
  });

  it("links an identical name first, even when a similar one comes before", () => {
    const { state, flags } = propose({ components: [{ name: "Prova" }, { name: "Prova 1" }] }, { assessments: [assessment("Prova 1")] });
    expect(state.components.map((c) => c.items.length)).toEqual([0, 1]);
    expect(flags[`component:${state.components[0].id}:links`]).toBe("Nenhuma avaliação com este nome.");
  });

  it("leaves alone the exam already chosen as the substitute", () => {
    const { state } = propose(
      { components: [{ name: "PS" }], substitute: {} },
      { assessments: [assessment("PS", { role: "substitute" })], rule: es1Rule },
    );
    expect(state.components[0].items).toEqual([]);
    expect(state.substitute.assessmentId).toBe("ps");
  });
});

describe("a group", () => {
  const lists = [assessment("Lista 1"), assessment("Lista 2")];
  const group = (values: object, assessments = lists) =>
    one({ name: "Listas", items: [{ name: "Lista 1" }, { name: "Lista 2" }], ...values }, assessments);

  it("links each part by its name, with the drop and the simple average", () => {
    const { component, own } = group({ aggregationText: "simple", dropLowestText: "a menor nota é descartada" });
    expect(component.items.map((item) => item.assessmentId)).toEqual(["lista-1", "lista-2"]);
    expect(component).toMatchObject({ aggregation: "average", drops: true, dropCount: "1" });
    expect([own("links"), own("aggregation"), own("drop")]).toEqual([undefined, undefined, undefined]);
  });

  it("reads the weights of the parts of a weighted average", () => {
    const { component, flags } = group({
      aggregationText: "weighted",
      items: [{ name: "Lista 1", weightText: "40%" }, { name: "Lista 2", weightText: "6" }],
    });
    expect(component.aggregation).toBe("weighted");
    expect(component.items.map((item) => item.weight)).toEqual(["40", ""]);
    expect(flags[`item:${component.items[1].id}:weight`]).toBe('O plano diz "6". Digite o peso em %.');
  });

  it("flags how the grades come in when the plan does not say, and does not drop in silence", () => {
    const { own, component } = group({ dropLowestText: "as menores notas" });
    expect(own("aggregation")).toBe("O plano não diz como as notas do grupo entram. Ficou média simples.");
    expect(own("drop")).toBe('O plano diz "as menores notas". Diga se descarta e quantas.');
    expect(component.drops).toBe(false);
  });

  it("keeps a part without an assessment, unlinked and named in the flag", () => {
    const { component, own } = group({ aggregationText: "simple" }, [assessment("Lista 1")]);
    expect(component.items.map((item) => item.assessmentId)).toEqual(["lista-1", null]);
    expect(own("links")).toBe("Nenhuma avaliação com este nome: Lista 2.");
  });

  it("stays whole when the course has one assessment for all the parts", () => {
    const { component, own } = group({ name: "Projeto" }, [assessment("Projeto")]);
    expect(component.items.map((item) => item.assessmentId)).toEqual(["projeto"]);
    expect(own("links")).toBe("O plano divide em partes (Lista 1, Lista 2). Aqui entra uma nota só, a de Projeto.");
  });
});

describe("the substitute exam", () => {
  const components = [{ name: "P1" }, { name: "Listas", items: [{ name: "Lista 1" }, { name: "Lista 2" }] }];
  const substitute = (values: object) => propose({ components, substitute: values });

  it.each([
    ["missed", "replaces_missed"],
    ["lowest", "replaces_lowest"],
    ["either", "replaces_missed_or_lowest"],
  ])("reads %s as %s", (appliesTo, mode) => {
    const { state, flags } = substitute({ appliesTo, requiresDocument: true, componentNames: ["P1"] });
    expect(state.substitute).toMatchObject({ on: true, mode, requiresDocument: true, assessmentId: null, leafIds: [state.components[0].id] });
    expect(Object.keys(flags).filter((field) => field.startsWith("substitute"))).toEqual([]);
  });

  it("chooses nothing the plan does not say", () => {
    const { state, flags } = substitute({});
    expect(state.substitute).toMatchObject({ on: true, mode: null, requiresDocument: false, leafIds: [] });
    expect(flags["substitute.mode"]).toBe("O plano não diz se vale para a menor nota também.");
    expect(flags["substitute.document"]).toBe("O plano não diz se exige documento.");
    expect(flags["substitute.leaves"]).toBe("O plano não diz para quais componentes ela vale.");
  });

  it("marks the known names, a whole group too, and flags the others", () => {
    const { state, flags } = substitute({ requiresDocument: false, componentNames: ["listas", "P9"] });
    expect(state.substitute.leafIds).toEqual(state.components[1].items.map((item) => item.id));
    expect(flags["substitute.leaves"]).toBe("Nenhum componente com este nome: P9.");
    expect(flags["substitute.document"]).toBeUndefined();
  });

  it("is off when the plan does not mention it, even over a saved rule that has it", () => {
    expect(propose({}, { rule: es1Rule }).state.substitute.on).toBe(false);
  });
});

describe("the recovery", () => {
  const recovery = (values: object, minimumAttendance: number | null = 0.75) => propose({ recovery: values }, { minimumAttendance });
  const full = { fromText: "3,0", toText: "menor que 6,0", resultText: "6,0", requiresAttendance: true };

  it("reads the range, the result and the attendance", () => {
    const { state, flags } = recovery(full);
    expect(state.complementary).toMatchObject({ on: true, assessmentId: null, from: "3,0", to: "6,0", setAverageTo: "6,0", requiresAttendance: true });
    expect(Object.keys(flags).filter((field) => field.startsWith("complementary"))).toEqual([]);
  });

  it("does not ask for an attendance the course does not have", () => {
    const { state, flags } = recovery(full, null);
    expect(state.complementary.requiresAttendance).toBe(false);
    expect(flags["complementary.attendance"]).toContain("Defina a presença mínima na aba Presença.");
  });

  it("leaves empty what the plan does not say, not the suggestion of the editor", () => {
    const { state, flags } = recovery({ fromText: "3,0" });
    expect(state.complementary).toMatchObject({ from: "3,0", to: "", setAverageTo: "", requiresAttendance: false });
    expect(flags["complementary.range"]).toBe("O plano não diz a faixa inteira.");
    expect(flags["complementary.setAverageTo"]).toBe("O plano não diz com que média fica quem passa.");
    expect(flags["complementary.attendance"]).toBe("O plano não diz se exige presença mínima.");
  });

  it("quotes what it cannot read", () => {
    const { flags } = recovery({ ...full, fromText: "30%", resultText: "a média das duas" });
    expect(flags["complementary.range"]).toBe('O plano diz "30%". Digite a faixa.');
    expect(flags["complementary.setAverageTo"]).toBe('O plano diz "a média das duas". Digite a média.');
  });

  it("is off when the plan does not mention it", () => {
    expect(propose({}, { rule: es1Rule }).state.complementary.on).toBe(false);
  });
});

describe("weights that only mean something together", () => {
  const weights = (texts: (string | null)[], input: Input = {}) => {
    const { state, flags } = propose({ components: texts.map((weightText, i) => ({ name: `C${i}`, weightText })), ...input });
    return { state, flags, read: state.components.map((c) => c.weight), flag: (i: number) => flags[`component:${state.components[i].id}:weight`] };
  };

  it("turns points into shares of the total, with the scale they add up to", () => {
    const { read, state, flags, flag } = weights(["30 pontos", "30 pts", "40 pontos"], { passingText: "60 pontos" });
    expect(read).toEqual(["30", "30", "40"]);
    expect([state.scale, state.passingGrade]).toEqual(["100", "60,0"]);
    expect(flags.scale).toBe("O plano soma pontos até 100. Aqui, cada nota é lançada de 0 a 100, não em pontos.");
    expect(flag(0)).toBe('Peso "30 pontos" de um total de 100: o app fez a conta, 30%.');
  });

  it("keeps the scale the plan gives", () => {
    expect(weights(["3 pontos", "7 pontos"], { scaleText: "0 a 10" }).state.scale).toBe("10");
  });

  it("divides loose weights by their sum, and a third still adds up to 100%", () => {
    expect(weights(["2", "peso 3"]).read).toEqual(["40", "60"]);
    const thirds = weights(["1", "1", "1"]);
    expect(weightsSum(thirds.state)).toEqual({ percent: 100, complete: true });
    expect(thirds.flag(0)).toBe('Peso "1" de um total de 3: o app fez a conta, 33,33%.');
    expect(weights(["30", "70"]).flag(0)).toBeUndefined(); // the same number, read either way
  });

  it.each([[["3", "30%"]], [["3 pontos", "7"]], [["3", null]], [["3"]], [["0", "3"]]])("does not mix %j", (texts) => {
    expect(weights(texts).read).toContain("");
  });
});

describe("the exams outside the average", () => {
  const exams = [assessment("P1"), assessment("SUB"), assessment("Exame", { kind: "assignment" })];

  it("links them by name, and they never enter a part", () => {
    const { state } = propose({ components: [{ name: "Provas", items: [{ name: "P1" }, { name: "SUB" }] }], substitute: { assessmentName: "Sub" } }, { assessments: exams });
    expect(state.substitute.assessmentId).toBe("sub");
    expect(state.components[0].items.map((item) => item.assessmentId)).toEqual(["p1", null]);
  });

  it("flags a name nobody has, and one that is not an exam", () => {
    const { state, flags } = propose({ substitute: { assessmentName: "PS" }, recovery: { assessmentName: "Exame" } }, { assessments: exams });
    expect([state.substitute.assessmentId, state.complementary.assessmentId]).toEqual([null, null]);
    expect(flags["substitute.assessment"]).toBe("Nenhuma avaliação com este nome: PS.");
    expect(flags["complementary.assessment"]).toBe('"Exame" está como trabalho, e aqui precisa ser uma prova.');
  });
});

it("says when the plan uses an assessment in two parts", () => {
  const items = [{ name: "P1" }, { name: "P2" }];
  const { state, flags } = propose({ components: [{ name: "A", items }, { name: "B", items }] }, { assessments: [assessment("P1"), assessment("P2")] });
  expect(flags[`component:${state.components[1].id}:links`]).toBe("O plano usa em mais de uma parte: P1, P2. Aqui, cada avaliação entra uma vez só.");
});

it("gives an empty form for a text without any rule", () => {
  const { state } = propose({}, { assessments: [assessment("P1")] });
  expect(state.components).toEqual([]);
  expect([state.substitute.on, state.complementary.on]).toEqual([false, false]);
});

it("gives a form that saves when the plan says everything", () => {
  const assessments = [assessment("P1"), assessment("P2")];
  const { state, flags } = propose(
    { scaleText: "0 a 10", passingText: "6,0", components: [{ name: "P1", weightText: "50%" }, { name: "P2", weightText: "50%" }] },
    { assessments },
  );
  expect(flags).toEqual({});
  const result = editorToRule(state, { assessments, minimumAttendance: null });
  expect(result.ok && Object.values(result.links.leafLinks)).toEqual(["p1", "p2"]);
});

describe("remainingFlags", () => {
  const { state, flags } = propose({ components: [{ name: "Listas", weightText: "3" }], substitute: { componentNames: ["Listas", "P9"] } });
  const [{ id }] = state.components;

  it("drops the flag of the field that changed, and only that one", () => {
    const left = remainingFlags(flags, state, updateComponent(state, id, { weight: "30" }));
    expect(Object.keys(flags).filter((field) => !(field in left))).toEqual([`component:${id}:weight`]);
  });

  it("drops the flag of the links when an assessment is linked", () => {
    const newId = ids();
    const once = linkAssessment(state, id, { id: "l1", name: "Lista 1" }, () => `x${newId()}`);
    const twice = linkAssessment(once, id, { id: "l2", name: "Lista 2" }, () => `x${newId()}`);
    const left = remainingFlags(remainingFlags(flags, state, once), once, twice);
    expect(Object.keys(flags).filter((field) => !(field in left))).toEqual([`component:${id}:links`]);
  });

  it("drops the flags of a component that was removed", () => {
    const left = remainingFlags(flags, state, { ...state, components: [] });
    expect(Object.keys(left).some((field) => field.startsWith("component:"))).toBe(false);
  });
});

import type { AssessmentKind } from "../schemas";
import { gradePercent, nameList } from "./compute-grades";
import { gradeInputText, gradeRangeMessage } from "./grade-text";
import { type GradingRule, gradingRuleSchema, leafIds } from "./rule";
import { type GradedAssessment, leafIdOf } from "./to-grades";

// The editor of the grading rule (docs/especificacao.md, section 7.6), as pure rules:
// the state of the form (fields as typed), what each button does to it, and
// the way back to a GradingRule with the links between its leaves and the
// assessments. The rule only knows leaf ids; the assessment points to its
// leaf by rule_key. The substitute and the complementary exam have no leaf:
// toGrades() finds them by their role.

export type EditorAssessment = Pick<GradedAssessment, "id" | "name" | "weight" | "role" | "ruleKey"> & {
  kind: AssessmentKind;
  date: string | null;
};

export type EditorItem = {
  id: string; // the leaf id, only while the component has two items or more
  assessmentId: string | null; // null: the rule has the part, but its assessment was removed
  name: string;
  weight: string; // %, inside the component
};

export type EditorComponent = {
  id: string; // never changes while the component exists
  name: string;
  weight: string; // %
  minimum: string; // "" = no minimum
  items: EditorItem[];
  aggregation: "average" | "weighted";
  drops: boolean;
  dropCount: string;
};

export type SubstituteMode = NonNullable<GradingRule["substituteExam"]>["mode"];

export type EditorState = {
  scale: string;
  passingGrade: string;
  components: EditorComponent[];
  substitute: {
    on: boolean;
    assessmentId: string | null; // null = not registered yet
    mode: SubstituteMode | null;
    leafIds: string[];
    requiresDocument: boolean;
    replacedLower: boolean; // the saved rule has onlyIfHigher: false, which saving here changes
  };
  complementary: {
    on: boolean;
    assessmentId: string | null;
    from: string;
    to: string;
    setAverageTo: string;
    requiresAttendance: boolean;
    savedAttendance: number | null; // the fraction in the saved rule
  };
};

export type RuleLinks = {
  leafLinks: Record<string, string>; // leaf id -> assessment id
  substituteAssessmentId: string | null;
  complementaryAssessmentId: string | null;
};

// ---- Names of the fields, for the errors ----

type ComponentField = "name" | "weight" | "minimum" | "links" | "aggregation" | "drop";
export const componentField = (id: string, field: ComponentField) => `component:${id}:${field}`;
export const itemField = (id: string) => `item:${id}:weight`;
export type EditorErrors = Partial<Record<string, string>>;

// ---- Numbers as typed ----

const readNumber = (text: string): number | null =>
  /^\d+([.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(",", ".")) : null;
// toFixed removes the floating point tail: 0.07 * 100 is 7.000000000000001.
export const percentText = (fraction: number) => gradeInputText(Number((fraction * 100).toFixed(6)));
export const gradeFieldText = (grade: number) => (Number.isInteger(grade) ? `${grade},0` : gradeInputText(grade));

// ---- From the rule to the form ----

// Two items or more: each item is a leaf. Less: the component is the leaf.
export const leafIdIn = (component: EditorComponent, item: EditorItem) =>
  component.items.length > 1 ? item.id : component.id;

export type EditorLeaf = { id: string; name: string };
export const editorLeaves = (state: EditorState): EditorLeaf[] =>
  state.components.flatMap((component) =>
    component.items.length > 1
      ? component.items.map(({ id, name }) => ({ id, name }))
      : [{ id: component.id, name: component.name }],
  );

export function initialEditorState({
  rule,
  isDefaultRule,
  assessments,
}: {
  rule: GradingRule | null;
  isDefaultRule: boolean;
  assessments: readonly EditorAssessment[];
}): EditorState {
  const byLeaf = new Map(
    assessments.flatMap((a): [string, EditorAssessment][] => {
      const leaf = leafIdOf(a, isDefaultRule);
      return a.role === "regular" && leaf !== null ? [[leaf, a]] : [];
    }),
  );
  const collapsed = new Map<string, string>(); // the only item of a group -> the component
  const components = (rule?.components ?? []).map((component): EditorComponent => {
    const ruleItems = component.items ?? [];
    const own = (id: string, name: string, weight?: number): EditorItem => {
      const assessment = byLeaf.get(id);
      return {
        id,
        assessmentId: assessment?.id ?? null,
        name: assessment?.name ?? name,
        weight: weight === undefined ? "" : percentText(weight),
      };
    };
    if (ruleItems.length === 1) collapsed.set(ruleItems[0].id, component.id);
    const items = ruleItems.length > 0 ? ruleItems.map((item) => own(item.id, item.name ?? item.id, item.weight)) : [own(component.id, component.name)];
    const grouped = items.length > 1;
    return {
      id: component.id,
      name: component.name,
      weight: percentText(component.weight),
      minimum: component.minimumGrade === undefined ? "" : gradeFieldText(component.minimumGrade),
      items: grouped ? items : items.filter((item) => item.assessmentId !== null),
      aggregation: grouped ? component.aggregation : "average",
      drops: grouped && Boolean(component.dropLowest),
      dropCount: String(component.dropLowest || 1),
    };
  });

  const substitute = rule?.substituteExam;
  const complementary = rule?.complementary;
  const withRole = (role: EditorAssessment["role"]) => assessments.find((a) => a.role === role)?.id ?? null;
  return {
    scale: gradeInputText(rule?.scale ?? 10),
    passingGrade: gradeFieldText(rule?.passingGrade ?? 6),
    components,
    substitute: {
      on: substitute !== undefined,
      assessmentId: withRole("substitute"),
      mode: substitute?.mode ?? null,
      leafIds: (substitute?.componentIds ?? []).map((id) => collapsed.get(id) ?? id),
      requiresDocument: substitute?.requiresDocument ?? false,
      replacedLower: substitute?.onlyIfHigher === false,
    },
    // The range and the average are only a suggestion until the switch is on.
    // 5.99 and not 5.9: averages are compared with 2 decimals.
    complementary: {
      on: complementary !== undefined,
      assessmentId: withRole("complementary"),
      from: gradeFieldText(complementary?.ifAverageBetween[0] ?? 3),
      to: gradeFieldText(complementary?.ifAverageBetween[1] ?? 5.99),
      setAverageTo: gradeFieldText(complementary?.onPass.setAverageTo ?? 6),
      requiresAttendance: complementary?.minimumAttendance !== undefined,
      savedAttendance: complementary?.minimumAttendance ?? null,
    },
  };
}

// ---- What the buttons do ----

const withLeaves = (state: EditorState, change: (ids: string[]) => string[]): EditorState => ({
  ...state,
  substitute: { ...state.substitute, leafIds: change(state.substitute.leafIds) },
});

export const addComponent = (state: EditorState, id: string): EditorState => ({
  ...state,
  components: [
    ...state.components,
    { id, name: "", weight: "", minimum: "", items: [], aggregation: "average", drops: false, dropCount: "1" },
  ],
});

export function updateComponent(state: EditorState, id: string, values: Partial<EditorComponent>): EditorState {
  return { ...state, components: state.components.map((c) => (c.id === id ? { ...c, ...values } : c)) };
}

export function removeComponent(state: EditorState, id: string): EditorState {
  const gone = state.components.find((component) => component.id === id);
  const leaves = new Set([id, ...(gone?.items.map((item) => item.id) ?? [])]);
  return withLeaves({ ...state, components: state.components.filter((c) => c.id !== id) }, (ids) =>
    ids.filter((leaf) => !leaves.has(leaf)),
  );
}

// From one assessment to two, the component stops being the leaf: both get
// new item ids, and what the substitute could replace follows the first.
export function linkAssessment(
  state: EditorState,
  componentId: string,
  assessment: Pick<EditorAssessment, "id" | "name">,
  newId: () => string,
): EditorState {
  const component = state.components.find((c) => c.id === componentId);
  if (!component) return state;
  const added = (): EditorItem => ({ id: newId(), assessmentId: assessment.id, name: assessment.name, weight: "" });
  if (component.items.length !== 1) return updateComponent(state, componentId, { items: [...component.items, added()] });
  const first = { ...component.items[0], id: newId() };
  return withLeaves(updateComponent(state, componentId, { items: [first, added()] }), (ids) =>
    ids.map((id) => (id === componentId ? first.id : id)),
  );
}

// Back to one: no items, and the component is the leaf again.
export function unlinkItem(state: EditorState, componentId: string, itemId: string): EditorState {
  const component = state.components.find((c) => c.id === componentId);
  if (!component) return state;
  const items = component.items.filter((item) => item.id !== itemId);
  if (items.length > 1)
    return withLeaves(updateComponent(state, componentId, { items }), (ids) => ids.filter((id) => id !== itemId));
  const [last] = items;
  return withLeaves(
    updateComponent(state, componentId, {
      items: items.filter((item) => item.assessmentId !== null),
      aggregation: "average",
      drops: false,
      dropCount: "1",
    }),
    // Before, a component with a single item was already the leaf.
    (ids) => (last ? ids.filter((id) => id !== itemId).map((id) => (id === last.id ? componentId : id)) : ids),
  );
}

// ---- What the screen shows ----

export function weightsSum(state: EditorState): { percent: number; complete: boolean } {
  const total = state.components.reduce((sum, component) => sum + (readNumber(component.weight) ?? 0), 0);
  const percent = Math.round(total * 100) / 100;
  return { percent, complete: percent === 100 };
}

// Regular assessments no component uses, without the two chosen exams.
export function outsideAssessments<T extends { id: string }>(state: EditorState, assessments: readonly T[]): T[] {
  const used = new Set(state.components.flatMap((component) => component.items.map((item) => item.assessmentId)));
  if (state.substitute.on) used.add(state.substitute.assessmentId);
  if (state.complementary.on) used.add(state.complementary.assessmentId);
  return assessments.filter((assessment) => !used.has(assessment.id));
}

// What saving leaves out of the average, with the weight the assessment has.
export function outsideText(outside: readonly EditorAssessment[]): string | undefined {
  if (outside.length === 0) return undefined;
  const names = outside.map(({ name, weight }) => `"${name}"${weight === null ? "" : ` (peso ${gradePercent(weight)})`}`);
  return `${nameList(names)} ${outside.length === 1 ? "vai" : "vão"} ficar fora da média.`;
}

// The rule carries a copy of the minimum attendance of the course; true when
// the course changed after the rule was saved.
export const attendanceIsStale = ({ complementary: c }: EditorState, minimumAttendance: number | null) =>
  c.on && c.requiresAttendance && c.savedAttendance !== null && c.savedAttendance !== minimumAttendance;

// ---- From the form to the rule ----

export type EditorResult = { ok: true; rule: GradingRule; links: RuleLinks } | { ok: false; errors: EditorErrors };

const WEIGHT = "Informe o peso em %, maior que 0 e até 100 (ex.: 30).";
const NO_ATTENDANCE = "Defina a presença mínima na aba Presença para usar isto.";

export function editorToRule(
  state: EditorState,
  context: { assessments: readonly EditorAssessment[]; minimumAttendance: number | null },
): EditorResult {
  const errors: EditorErrors = {};
  const fail = (field: string, message: string) => void (errors[field] ??= message);
  // NaN when invalid: the message is already on the field, and the schema
  // below refuses the rule in any case.
  const grade = (text: string, field: string, max: number) => {
    const value = readNumber(text);
    if (value === null || value > max) fail(field, gradeRangeMessage(max));
    return value ?? NaN;
  };
  const percent = (text: string, field: string, max: number, message: string) => {
    const value = readNumber(text);
    if (value === null || value <= 0 || value > max) fail(field, message);
    return value === null ? NaN : value / 100;
  };

  const readScale = readNumber(state.scale);
  if (!readScale) fail("scale", "Informe a nota máxima, maior que 0 (ex.: 10).");
  const scale = readScale || NaN;
  const max = readScale || Infinity;
  const passing = readNumber(state.passingGrade);
  if (passing === null || passing > max) fail("passingGrade", readScale ? gradeRangeMessage(readScale) : "Informe a média para aprovar (ex.: 6,0).");

  const names = new Map(context.assessments.map((assessment) => [assessment.id, assessment.name]));
  const leafLinks: Record<string, string> = {};
  if (state.components.length === 0) fail("components", "Adicione pelo menos um componente.");
  const components = state.components.map((component) => {
    const field = (name: ComponentField) => componentField(component.id, name);
    const name = component.name.trim();
    if (!name) fail(field("name"), "Informe o nome do componente.");
    else if (name.length > 80) fail(field("name"), "O nome pode ter até 80 caracteres.");
    for (const item of component.items) if (item.assessmentId) leafLinks[leafIdIn(component, item)] = item.assessmentId;

    const base = {
      id: component.id,
      name,
      weight: percent(component.weight, field("weight"), 100, WEIGHT),
      ...(component.minimum.trim() && { minimumGrade: minimumGrade(component.minimum, field("minimum")) }),
    };
    if (component.items.length < 2) return base;
    const weighted = component.aggregation === "weighted";
    return {
      ...base,
      aggregation: component.aggregation,
      items: component.items.map((item) => ({
        id: item.id,
        name: (item.assessmentId && names.get(item.assessmentId)) || item.name,
        ...(weighted && { weight: percent(item.weight, itemField(item.id), Infinity, "Informe o peso em %, maior que 0 (ex.: 50).") }),
      })),
      ...(component.drops && { dropLowest: dropped(component, field("drop")) }),
    };
  });
  function minimumGrade(text: string, field: string) {
    const value = readNumber(text);
    if (value === null) fail(field, "Informe um número, ou deixe vazio para não ter mínimo.");
    else if (value > max) fail(field, `A nota mínima não pode passar de ${gradeInputText(max)}.`);
    return value ?? NaN;
  }
  function dropped(component: EditorComponent, field: string) {
    const most = component.items.length - 1;
    const value = /^\d+$/.test(component.dropCount.trim()) ? Number(component.dropCount) : NaN;
    if (!(value >= 1 && value <= most)) fail(field, most === 1 ? "Com 2 avaliações, só dá para descartar 1." : `Informe um número inteiro de 1 a ${most}.`);
    return value;
  }

  const { substitute, complementary } = state;
  const leaves = new Set(editorLeaves(state).map((leaf) => leaf.id));
  const componentIds = substitute.leafIds.filter((id) => leaves.has(id));
  if (substitute.on) {
    if (substitute.mode === null) fail("substitute.mode", "Escolha no lugar de que nota ela vale.");
    if (componentIds.length === 0) fail("substitute.leaves", "Escolha pelo menos um componente.");
  }

  let range: [number, number] = [0, 0];
  let setAverageTo = 0;
  if (complementary.on) {
    range = [grade(complementary.from, "complementary.range", max), grade(complementary.to, "complementary.range", max)];
    if (range[0] > range[1]) fail("complementary.range", "A faixa está invertida: o primeiro valor precisa ser o menor.");
    setAverageTo = grade(complementary.setAverageTo, "complementary.setAverageTo", max);
    if (complementary.requiresAttendance && context.minimumAttendance === null) fail("complementary.attendance", NO_ATTENDANCE);
  }

  const parsed = gradingRuleSchema.safeParse({
    version: 1,
    scale,
    passingGrade: passing ?? NaN,
    components,
    ...(substitute.on && {
      substituteExam: { mode: substitute.mode, componentIds, requiresDocument: substitute.requiresDocument, onlyIfHigher: true },
    }),
    ...(complementary.on && {
      complementary: {
        ifAverageBetween: range,
        ...(complementary.requiresAttendance && { minimumAttendance: context.minimumAttendance }),
        onPass: { setAverageTo },
        onFail: "keep",
      },
    }),
  });
  const links: RuleLinks = {
    leafLinks,
    substituteAssessmentId: substitute.on ? substitute.assessmentId : null,
    complementaryAssessmentId: complementary.on ? complementary.assessmentId : null,
  };
  if (!parsed.success)
    for (const issue of parsed.error.issues)
      fail(schemaField(issue.path, state), issue.code === "custom" ? issue.message : schemaMessage(issue.path));
  for (const { field, message } of linkProblems(state.components, links, context.assessments)) fail(field, message);

  if (!parsed.success || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, rule: parsed.data, links };
}

// The field an issue of gradingRuleSchema belongs to. The checks above come
// first and say it better; this is for what only the schema knows.
function schemaField(path: PropertyKey[], state: EditorState): string {
  const [root, index, key, itemIndex] = path;
  if (root === "scale" || root === "passingGrade") return root;
  if (root === "components") {
    const component = typeof index === "number" ? state.components[index] : undefined;
    if (!component) return "components";
    if (key === "items" && typeof itemIndex === "number" && component.items[itemIndex]) return itemField(component.items[itemIndex].id);
    const fields: Record<string, ComponentField> = { name: "name", weight: "weight", minimumGrade: "minimum", dropLowest: "drop" };
    return componentField(component.id, fields[String(key)] ?? "links");
  }
  if (root === "substituteExam") return index === "mode" ? "substitute.mode" : "substitute.leaves";
  if (root === "complementary") {
    if (index === "onPass") return "complementary.setAverageTo";
    return index === "minimumAttendance" ? "complementary.attendance" : "complementary.range";
  }
  return "form";
}

function schemaMessage(path: PropertyKey[]): string {
  if (path.length === 1 && path[0] === "components") return "A regra aceita até 40 componentes.";
  if (path[0] === "components" && path[2] === "items" && path.length === 3) return "Um componente aceita até 60 avaliações.";
  return "Confira este valor.";
}

// ---- The links, checked by the form and again by the server ----

export type LinkProblem = { field: string; message: string };

export function linkProblems(
  components: readonly { id: string; items?: readonly { id: string }[] }[],
  { leafLinks, substituteAssessmentId, complementaryAssessmentId }: RuleLinks,
  assessments: readonly Pick<EditorAssessment, "id" | "name" | "kind">[],
): LinkProblem[] {
  const problems: LinkProblem[] = [];
  const add = (field: string, message: string) => void problems.push({ field, message });
  const byId = new Map(assessments.map((assessment) => [assessment.id, assessment]));
  const known = (id: string, field: string) => {
    const found = byId.get(id);
    if (!found) add(field, "Uma avaliação ligada não é desta disciplina. Recarregue a página.");
    return found;
  };

  const linked = new Set<string>();
  // Items first: with a single assessment the leaf is the component.
  for (const component of components) {
    const field = componentField(component.id, "links");
    for (const leaf of new Set([component.id, ...(component.items ?? []).map((item) => item.id)])) {
      const id = Object.hasOwn(leafLinks, leaf) ? leafLinks[leaf] : undefined;
      if (id === undefined) continue;
      const assessment = known(id, field);
      if (assessment && linked.has(id)) add(field, `"${assessment.name}" está ligada mais de uma vez na regra.`);
      linked.add(id);
    }
  }

  const exam = (id: string | null, field: string, what: string) => {
    const assessment = id === null ? undefined : known(id, field);
    if (!assessment) return;
    if (assessment.kind !== "exam") add(field, `A ${what} precisa ser uma prova.`);
    if (linked.has(assessment.id)) add(field, `"${assessment.name}" já está ligada a um componente da média.`);
  };
  exam(substituteAssessmentId, "substitute.assessment", "substitutiva");
  exam(complementaryAssessmentId, "complementary.assessment", "recuperação");
  if (complementaryAssessmentId !== null && complementaryAssessmentId === substituteAssessmentId)
    add("complementary.assessment", "A mesma prova não pode ser a substitutiva e a recuperação.");
  return problems;
}

// What only a payload that did not come from the editor would have.
export function foreignLink(rule: GradingRule, links: RuleLinks): string | null {
  const leaves = new Set(leafIds(rule));
  if (Object.keys(links.leafLinks).some((leaf) => !leaves.has(leaf))) return "Uma ligação cita uma parte que não existe na regra. Recarregue a página.";
  if ((links.substituteAssessmentId !== null && !rule.substituteExam) || (links.complementaryAssessmentId !== null && !rule.complementary))
    return "A regra não prevê a prova escolhida. Recarregue a página.";
  return null;
}

import type { GradingRuleResponse } from "@/ai/grading-rule";
import { nameList } from "./grading/compute-grades";
import type { GradingRule } from "./grading/rule";
import {
  type EditorAssessment,
  type EditorComponent,
  type EditorResult,
  type EditorState,
  type RuleLinks,
  type SubstituteMode,
  editorLeaves,
  editorToRule,
  initialEditorState,
  outsideAssessments,
  outsideText,
  weightsSum,
} from "./grading/rule-editor";
import { type ProposalFlags, type RuleProposal, proposalToEditor } from "./grading/rule-proposal";
import { type ExistingAssessment, type ReviewedAssessment, type SyllabusReview, itemsToConfirm } from "./reading-review";
import type { SyllabusDraft } from "./syllabus-draft";

// "Como a média é calculada", in the review of a plan (docs/especificacao.md, section
// 7.3): the rule that came with the reading, as pure rules. It is the state of
// the rule editor, over assessments that are not saved yet: one of the reading
// is known by the key of its item ("a0"), and one only the course has by its
// id. The server turns both into ids (src/services/confirm-reading.ts).

export type PlanRule = {
  response: GradingRuleResponse | null; // null: nothing to propose
  reason: string | null; // why
  notes: string | null;
  contradictions: string[];
  text: { text: string; page: number | null } | null;
  names: string[]; // of the assessments, as the AI wrote them, by position
};

export function planRuleOf(draft: SyllabusDraft): PlanRule | null {
  // Missing in a reading made before the rule came with it.
  const { rule = null, contradictions = [], assessments } = draft.response as Partial<SyllabusDraft["response"]>;
  const text = draft.gradingRule && { text: draft.gradingRule.text, page: draft.gradingRule.page };
  const usable = rule !== null && rule.unsupportedReason === null && rule.components.length > 0;
  if (!usable && !rule?.unsupportedReason && !text && contradictions.length === 0) return null;
  return {
    response: usable ? rule : null,
    reason: usable
      ? null
      : rule?.unsupportedReason
        ? `A regra deste plano não cabe no modelo do app: ${rule.unsupportedReason}`
        : "A leitura não conseguiu separar a regra em partes.",
    notes: rule?.notes ?? null,
    contradictions,
    text,
    names: (assessments ?? []).map((assessment) => assessment.name),
  };
}

// The assessments the course will have after "Confirmar": an item left out
// counts only when the course already has it.
export function ruleAssessments(items: readonly ReviewedAssessment[], existing: readonly ExistingAssessment[]): EditorAssessment[] {
  const byId = new Map(existing.map((assessment) => [assessment.id, assessment]));
  const inPlan = new Set<string>();
  const read = items.flatMap((item): EditorAssessment[] => {
    const current = item.match.type === "new" ? undefined : byId.get(item.match.existingId);
    if (current) inPlan.add(current.id);
    else if (!item.included) return [];
    const fromPlan = item.included && (!current || item.resolution !== "keep");
    return [
      {
        id: item.key,
        name: current?.name ?? item.name,
        kind: current && !(fromPlan && item.kind !== null) ? current.kind : item.savedKind,
        weight: (fromPlan ? item.weight : null) ?? current?.weight ?? null,
        date: (fromPlan ? item.date : null) ?? current?.date ?? null,
        role: current?.role ?? "regular",
        ruleKey: null,
      },
    ];
  });
  const others = existing.filter(({ id }) => !inPlan.has(id)).map(({ id, name, kind, weight, date, role }) => ({ id, name, kind, weight, date, role, ruleKey: null }));
  return [...read, ...others];
}

// The proposal, with the same conversion as "Propor regra com IA". The names
// the AI used in the rule are the ones it gave to the assessments, so a name
// corrected in the review does not undo a link.
export function proposePlanRule(
  response: GradingRuleResponse,
  names: readonly string[],
  assessments: readonly EditorAssessment[],
  minimumAttendance: number | null,
): RuleProposal {
  const asRead = new Map(names.map((name, index) => [`a${index}`, name]));
  const named = assessments.map((assessment) => ({ ...assessment, name: asRead.get(assessment.id) ?? assessment.name }));
  // Not random: the server and the browser draw the same page.
  let count = 0;
  return proposalToEditor({
    response,
    assessments: named,
    minimumAttendance,
    base: initialEditorState({ rule: null, isDefaultRule: true, assessments: named }),
    newId: () => `r${++count}`,
  });
}

// The rule over the assessments as they are now: with their current names,
// and without the ones that left the review.
export function withCurrentAssessments(state: EditorState, assessments: readonly EditorAssessment[]): EditorState {
  const byId = new Map(assessments.map((assessment) => [assessment.id, assessment]));
  const still = (id: string | null) => (id !== null && byId.has(id) ? id : null);
  return {
    ...state,
    components: state.components.map((component): EditorComponent => {
      const items = component.items.map((item) => ({
        ...item,
        assessmentId: still(item.assessmentId),
        name: byId.get(item.assessmentId ?? "")?.name ?? item.name,
      }));
      return { ...component, items: items.length === 1 ? items.filter((item) => item.assessmentId !== null) : items };
    }),
    substitute: { ...state.substitute, assessmentId: still(state.substitute.assessmentId) },
    complementary: { ...state.complementary, assessmentId: still(state.complementary.assessmentId) },
  };
}

export type RuleLine = { key: string; name: string; text: string; weight: string | null };

export type ReviewedRule = {
  state: EditorState;
  result: EditorResult;
  parts: RuleLine[];
  exams: RuleLine[]; // the substitute and the recovery
  general: string;
  checks: string[]; // "Confira isto", besides what the AI wrote
  // Every required field filled, the weights at 100% and an assessment in
  // every part: the box comes marked. "Confira" alone does not unmark it.
  ready: boolean;
  covered: ReadonlySet<string>; // assessments that weigh by the rule
};

const MODES: Record<SubstituteMode, string> = {
  replaces_missed: "no lugar da prova perdida",
  replaces_lowest: "no lugar da menor nota",
  replaces_missed_or_lowest: "no lugar da prova perdida ou, sem nenhuma, da menor nota",
};

const shownPercent = (text: string) => {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) ? `${String(Math.round(value * 100) / 100).replace(".", ",")}%` : null;
};

function partText(component: EditorComponent): string {
  const { items, aggregation, drops, dropCount, minimum } = component;
  const names = items.map(
    (item) =>
      item.name +
      (item.assessmentId ? "" : " (sem avaliação)") +
      (aggregation === "weighted" && items.length > 1 ? ` (${shownPercent(item.weight) ?? "sem peso"})` : ""),
  );
  const what =
    names.length === 0
      ? "nenhuma avaliação ligada"
      : names.length === 1
        ? names[0]
        : `média ${aggregation === "weighted" ? "ponderada" : "simples"} de ${nameList(names)}`;
  const dropped = drops && items.length > 1 && (dropCount === "1" ? ", sem a menor nota" : `, sem as ${dropCount} menores notas`);
  return `${what}${dropped || ""}${minimum ? `, com nota mínima ${minimum}` : ""}`;
}

function examLines(state: EditorState, names: ReadonlyMap<string, string>): RuleLine[] {
  const { substitute, complementary } = state;
  const lines: RuleLine[] = [];
  const nameOf = (id: string | null) => names.get(id ?? "") ?? "ainda não cadastrada";
  if (substitute.on) {
    const leaves = editorLeaves(state).filter((leaf) => substitute.leafIds.includes(leaf.id));
    const text = [
      nameOf(substitute.assessmentId),
      substitute.mode && MODES[substitute.mode],
      leaves.length > 0 && `vale para ${nameList(leaves.map((leaf) => leaf.name))}`,
      "só troca se for maior",
      substitute.requiresDocument && "exige documento",
    ];
    lines.push({ key: "substitute", name: "Substitutiva", text: text.filter(Boolean).join(", "), weight: null });
  }
  if (complementary.on) {
    const { from, to, setAverageTo, requiresAttendance } = complementary;
    const text = [
      nameOf(complementary.assessmentId),
      from && to && `para média de ${from} a ${to}`,
      setAverageTo && `quem passa fica com ${setAverageTo}`,
      requiresAttendance && "exige a presença mínima",
    ];
    lines.push({ key: "recovery", name: "Recuperação", text: text.filter(Boolean).join(", "), weight: null });
  }
  return lines;
}

// "component:r1:weight" -> the name of the part.
function fieldLabels(state: EditorState): (field: string) => string | null {
  const names = new Map(state.components.flatMap((c) => [[c.id, c.name] as const, ...c.items.map((item) => [item.id, item.name] as const)]));
  return (field) => {
    const [root, id] = field.split(":");
    if (root === "component" || root === "item") return names.get(id)?.trim() || "Parte sem nome";
    if (root.startsWith("substitute")) return "Substitutiva";
    if (root.startsWith("complementary")) return "Recuperação";
    return null;
  };
}

export function reviewRule(
  { state: kept, flags }: { state: EditorState; flags: ProposalFlags },
  assessments: readonly EditorAssessment[],
  minimumAttendance: number | null,
): ReviewedRule {
  const state = withCurrentAssessments(kept, assessments);
  const result = editorToRule(state, { assessments, minimumAttendance });
  const errors = result.ok ? {} : result.errors;
  const weights = weightsSum(state);
  const label = fieldLabels(state);
  const byField = Object.entries({ ...errors, ...flags }).flatMap(([field, message]) => {
    const name = label(field);
    return message ? [name ? `${name}: ${message}` : message] : [];
  });
  const outside = outsideText(outsideAssessments(state, assessments));
  const checks = [
    ...(!weights.complete && weights.percent > 0 ? [`Os pesos da regra somam ${shownPercent(String(weights.percent))}, não 100%.`] : []),
    ...byField,
    ...(outside ? [outside] : []),
  ];
  const used = [...state.components.flatMap((component) => component.items.map((item) => item.assessmentId))];
  if (state.substitute.on) used.push(state.substitute.assessmentId);
  if (state.complementary.on) used.push(state.complementary.assessmentId);
  return {
    state,
    result,
    parts: state.components.map((component) => ({
      key: component.id,
      name: component.name.trim() || "Parte sem nome",
      text: partText(component),
      weight: shownPercent(component.weight),
    })),
    exams: examLines(state, new Map(assessments.map(({ id, name }) => [id, name]))),
    general: `Notas de 0 a ${state.scale || "?"}, aprovação com média ${state.passingGrade || "?"}.`,
    checks,
    ready: result.ok && weights.complete && state.components.every((c) => c.items.some((item) => item.assessmentId !== null)),
    covered: new Set(used.filter((id) => id !== null)),
  };
}

// ---- What is sent ----

// `links` point to an id of the course or to "new:N", the Nth item sent.
export type RuleConfirmation = { rule: GradingRule; links: RuleLinks; replaces: boolean };

export const newItemRef = (index: number) => `new:${index}`;

export function ruleConfirmation(result: EditorResult, review: SyllabusReview, replaces: boolean): RuleConfirmation | null {
  if (!result.ok) return null;
  const sent = new Map(itemsToConfirm(review.items).map((item, index) => [item.key, newItemRef(index)]));
  const refs = new Map(review.items.map((item) => [item.key, item.match.type === "new" ? sent.get(item.key) : item.match.existingId]));
  const ref = (id: string) => refs.get(id) ?? id;
  const { leafLinks, substituteAssessmentId, complementaryAssessmentId } = result.links;
  return {
    rule: result.rule,
    links: {
      leafLinks: Object.fromEntries(Object.entries(leafLinks).map(([leaf, id]) => [leaf, ref(id)])),
      substituteAssessmentId: substituteAssessmentId && ref(substituteAssessmentId),
      complementaryAssessmentId: complementaryAssessmentId && ref(complementaryAssessmentId),
    },
    replaces,
  };
}

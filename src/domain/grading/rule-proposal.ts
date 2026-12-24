import type { GradingRuleResponse } from "@/ai/grading-rule";
import { nameKey } from "../name-key";
import { gradeInputText } from "./grade-text";
import {
  type RelativeWeights,
  parseDropText,
  parseGradeValueText,
  parseRelativeWeights,
  parseScaleText,
  parseWeightText,
} from "../transcribed-values";
import {
  type EditorAssessment,
  type EditorComponent,
  type EditorItem,
  type EditorState,
  type SubstituteMode,
  componentField,
  gradeFieldText,
  itemField,
  leafIdIn,
  percentText,
} from "./rule-editor";

// From the rule as the AI copied it to the fields of the editor (docs/especificacao.md,
// section 9). Only what the code can read becomes a value; the rest stays
// empty, or as it was, with a flag. Nothing here is saved: the student checks
// it and presses "Salvar regra".

// Field key (the same of EditorErrors, plus "substitute.document") -> the
// short sentence next to "Confira".
export type ProposalFlags = Partial<Record<string, string>>;
export type RuleProposal = { state: EditorState; flags: ProposalFlags };

// The plan averages in a way the editor cannot hold. Nothing is proposed.
export const UNSUPPORTED_RULE = "A regra do plano não cabe no formulário do app, então nada foi proposto.";

type ResponseComponent = GradingRuleResponse["components"][number];

const MODE: Record<"missed" | "lowest" | "either", SubstituteMode> = {
  missed: "replaces_missed",
  lowest: "replaces_lowest",
  either: "replaces_missed_or_lowest",
};

const said = (text: string, ask: string) => `O plano diz "${text}". ${ask}`;

export function proposalToEditor({
  response,
  assessments,
  minimumAttendance,
  base,
  newId,
}: {
  response: GradingRuleResponse;
  assessments: readonly EditorAssessment[];
  minimumAttendance: number | null;
  base: EditorState; // what is on the screen now
  newId: () => string;
}): RuleProposal {
  const flags: ProposalFlags = {};
  const weights = parseRelativeWeights(response.components.map((component) => component.weightText));

  // ---- General ----
  // Points ("30 pontos", "70 pontos") without a scale: the most one can add up.
  const points = weights?.points ? weights.sum : null;
  const readScale = response.scaleText === null ? points : parseScaleText(response.scaleText);
  const scale = readScale === null ? base.scale : gradeInputText(readScale);
  if (points !== null && readScale !== null)
    flags.scale = `O plano soma pontos até ${gradeInputText(points)}. Aqui, cada nota é lançada de 0 a ${scale}, não em pontos.`;
  else if (response.scaleText === null) flags.scale = "O plano não diz a nota máxima.";
  else if (readScale === null) flags.scale = said(response.scaleText, "Digite a nota máxima.");

  const readPassing = response.passingText === null ? null : parseGradeValueText(response.passingText);
  if (response.passingText === null) flags.passingGrade = "O plano não diz a média para aprovar.";
  else if (readPassing === null) flags.passingGrade = said(response.passingText, "Digite a média para aprovar.");

  // ---- Components, and the assessments with exactly their names ----
  const free = new Map(assessments.map((a) => [nameKey(a.name), a]));
  const known = new Set(free.keys());
  const take = (name: string) => {
    const found = free.get(nameKey(name));
    if (found) free.delete(nameKey(name));
    return found;
  };
  // The substitute and the recovery come first: never a part of the average.
  const exam = (read: { assessmentName: string | null } | null, current: string | null, field: string) => {
    if (read === null) return current;
    const found = read.assessmentName === null ? undefined : take(read.assessmentName);
    if (found && found.kind !== "exam") flags[field] = `"${found.name}" está como trabalho, e aqui precisa ser uma prova.`;
    else if (!found && read.assessmentName !== null) flags[field] = `Nenhuma avaliação com este nome: ${read.assessmentName}.`;
    const id = found ? (found.kind === "exam" ? found.id : null) : current;
    for (const [key, assessment] of free) if (assessment.id === id) free.delete(key);
    return id;
  };
  const substituteId = exam(response.substitute, base.substitute.assessmentId, "substitute.assessment");
  const recoveryId = exam(response.recovery, base.complementary.assessmentId, "complementary.assessment");
  const seen = new Set<string>();
  const components = response.components.map((read, index) => {
    const component = toComponent(read, shareOf(weights, index), { take, known, newId, flags });
    const key = nameKey(read.name);
    if (seen.has(key)) flags[componentField(component.id, "name")] = "Este nome aparece mais de uma vez na regra.";
    seen.add(key);
    return component;
  });
  // Only now, with every identical name linked, the ones that look alike.
  components.forEach((component, index) => {
    if (component.items.length > 0) return;
    const alike = [...free.values()].filter((a) => looksPartOf(a.name, component.name)).map((a) => a.name);
    flags[componentField(component.id, "links")] =
      alike.length === 0
        ? (repeated(response.components[index].items, known) ?? "Nenhuma avaliação com este nome.")
        : alike.length === 1
          ? `1 avaliação parece ser deste componente (${alike[0]}).`
          : `${alike.length} avaliações parecem ser deste componente (${alike.join(", ")}).`;
    // It will be a group once the student links them.
    if (alike.length > 1) flagAggregation(response.components[index], component, flags);
  });

  return {
    state: {
      scale,
      passingGrade: readPassing === null ? base.passingGrade : gradeFieldText(readPassing),
      components,
      substitute: toSubstitute(response.substitute, response.components, components, substituteId, flags),
      complementary: toRecovery(response.recovery, base, recoveryId, minimumAttendance, flags),
    },
    flags,
  };
}

type Share = { fraction: number; sum: number; points: boolean };
const shareOf = (weights: RelativeWeights | null, index: number): Share | undefined =>
  weights ? { fraction: weights.fractions[index], sum: weights.sum, points: weights.points } : undefined;

// Named by the plan in two parts: only one of them gets the assessment.
function repeated(items: readonly { name: string }[], known: ReadonlySet<string>): string | undefined {
  const names = items.filter((item) => known.has(nameKey(item.name))).map((item) => item.name);
  return names.length > 0 ? `O plano usa em mais de uma parte: ${names.join(", ")}. Aqui, cada avaliação entra uma vez só.` : undefined;
}

function weightField(text: string | null, share: Share | undefined, field: string, flags: ProposalFlags): string {
  if (share) {
    const weight = percentText(share.fraction);
    // "30 de 100" is 30% whichever way it is read; "3 de 10" was turned into it.
    if (share.points || share.sum !== 100)
      flags[field] = `Peso "${text}" de um total de ${gradeInputText(share.sum)}: o app fez a conta, ${gradeInputText(Number((share.fraction * 100).toFixed(2)))}%.`;
    return weight;
  }
  if (text === null) {
    flags[field] = "O plano não diz o peso.";
    return "";
  }
  const reading = parseWeightText(text);
  if (reading.kind === "weight") return percentText(reading.fraction);
  flags[field] = said(text, "Digite o peso em %.");
  return "";
}

function toComponent(
  read: ResponseComponent,
  share: Share | undefined,
  {
    take,
    known,
    newId,
    flags,
  }: { take: (name: string) => EditorAssessment | undefined; known: ReadonlySet<string>; newId: () => string; flags: ProposalFlags },
): EditorComponent {
  const id = newId();
  const drops = read.dropLowestText === null ? null : parseDropText(read.dropLowestText);
  const component: EditorComponent = {
    id,
    name: read.name,
    weight: weightField(read.weightText, share, componentField(id, "weight"), flags),
    minimum: "",
    items: [],
    aggregation: read.aggregationText === "weighted" ? "weighted" : "average",
    drops: drops !== null,
    dropCount: String(drops ?? 1),
  };
  if (read.minimumText !== null) {
    const minimum = parseGradeValueText(read.minimumText);
    if (minimum === null) flags[componentField(id, "minimum")] = said(read.minimumText, "Digite a nota mínima.");
    else component.minimum = gradeFieldText(minimum);
  }
  if (read.dropLowestText !== null && drops === null)
    flags[componentField(id, "drop")] = said(read.dropLowestText, "Diga se descarta e quantas.");

  const parts = read.items.length > 1 ? read.items.map((part) => ({ ...part, assessment: take(part.name) })) : [];
  // An assessment for the whole ("Projeto") and none for its parts: the
  // student registers one grade, so the component stays whole.
  const whole = parts.some((part) => part.assessment) ? undefined : (take(read.name) ?? (read.items.length === 1 ? take(read.items[0].name) : undefined));
  if (whole) {
    component.items = [{ id: newId(), assessmentId: whole.id, name: whole.name, weight: "" }];
    if (parts.length > 0)
      flags[componentField(id, "links")] =
        `O plano divide em partes (${parts.map((part) => part.name).join(", ")}). Aqui entra uma nota só, a de ${whole.name}.`;
    return component;
  }
  if (parts.length === 0) return component;

  const weighted = read.aggregationText === "weighted" || (read.aggregationText === null && parts.some((part) => part.weightText !== null));
  component.aggregation = weighted ? "weighted" : "average";
  const weights = weighted ? parseRelativeWeights(parts.map((part) => part.weightText)) : null;
  component.items = parts.map((part, index): EditorItem => {
    const itemId = newId();
    return {
      id: itemId,
      assessmentId: part.assessment?.id ?? null,
      name: part.assessment?.name ?? part.name,
      weight: weighted ? weightField(part.weightText, shareOf(weights, index), itemField(itemId), flags) : "",
    };
  });
  flagAggregation(read, component, flags);
  const unlinked = parts.filter((part) => !part.assessment);
  const missing = unlinked.filter((part) => !known.has(nameKey(part.name))).map((part) => part.name);
  const twice = repeated(unlinked, known);
  if (twice) flags[componentField(id, "links")] = twice;
  else if (missing.length > 0) flags[componentField(id, "links")] = `Nenhuma avaliação com este nome: ${missing.join(", ")}.`;
  return component;
}

function flagAggregation(read: ResponseComponent, component: EditorComponent, flags: ProposalFlags) {
  if (read.aggregationText === null) flags[componentField(component.id, "aggregation")] = `O plano não diz como as notas do grupo entram. Ficou média ${component.aggregation === "weighted" ? "ponderada" : "simples"}.`;
}

// "Lista 1" may be a part of "Listas": the same start, up to where a word
// ends. "P10" is not a part of "P1".
function looksPartOf(assessment: string, component: string): boolean {
  const name = nameKey(assessment);
  const key = nameKey(component);
  const words = key.split(" ");
  const singular = (word: string) => word.replace(/oes$/, "ao").replace(/s$/, "");
  const starts = [key, words.map(singular).join(" "), [singular(words[0]), ...words.slice(1)].join(" ")];
  return starts.some((start) => {
    if (!name.startsWith(start)) return false;
    const rest = name.slice(start.length);
    return rest === "" || /^[^a-z0-9]/.test(rest) || (/^\d/.test(rest) && /[a-z]$/.test(start));
  });
}

function toSubstitute(
  read: GradingRuleResponse["substitute"],
  readComponents: readonly ResponseComponent[],
  components: readonly EditorComponent[],
  assessmentId: string | null,
  flags: ProposalFlags,
): EditorState["substitute"] {
  if (read === null) return { on: false, assessmentId, mode: null, leafIds: [], requiresDocument: false, replacedLower: false };

  if (read.appliesTo === null) flags["substitute.mode"] = "O plano não diz se vale para a menor nota também.";
  if (read.requiresDocument === null) flags["substitute.document"] = "O plano não diz se exige documento.";
  const leafIds = new Set<string>();
  const unknown: string[] = [];
  for (const name of read.componentNames) {
    const key = nameKey(name);
    const found = components.flatMap((component, index) => {
      const leaves = component.items.length > 1 ? component.items.map((item) => leafIdIn(component, item)) : [component.id];
      if (nameKey(readComponents[index].name) === key) return leaves;
      return leaves.filter((_, i) => component.items[i] && nameKey(component.items[i].name) === key);
    });
    if (found.length === 0) unknown.push(name);
    for (const id of found) leafIds.add(id);
  }
  if (read.componentNames.length === 0) flags["substitute.leaves"] = "O plano não diz para quais componentes ela vale.";
  else if (unknown.length > 0) flags["substitute.leaves"] = `Nenhum componente com este nome: ${unknown.join(", ")}.`;
  return {
    on: true,
    assessmentId,
    mode: read.appliesTo && MODE[read.appliesTo],
    leafIds: [...leafIds],
    requiresDocument: read.requiresDocument ?? false,
    replacedLower: false,
  };
}

function toRecovery(
  read: GradingRuleResponse["recovery"],
  base: EditorState,
  assessmentId: string | null,
  minimumAttendance: number | null,
  flags: ProposalFlags,
): EditorState["complementary"] {
  if (read === null) return { ...base.complementary, on: false, requiresAttendance: false, savedAttendance: null };

  const from = read.fromText === null ? null : parseGradeValueText(read.fromText);
  const to = read.toText === null ? null : parseGradeValueText(read.toText);
  const unread = [from === null ? read.fromText : null, to === null ? read.toText : null].filter((text) => text !== null);
  if (unread.length > 0) flags["complementary.range"] = said(unread.join(" / "), "Digite a faixa.");
  else if (from === null || to === null) flags["complementary.range"] = "O plano não diz a faixa inteira.";

  const result = read.resultText === null ? null : parseGradeValueText(read.resultText);
  if (read.resultText === null) flags["complementary.setAverageTo"] = "O plano não diz com que média fica quem passa.";
  else if (result === null) flags["complementary.setAverageTo"] = said(read.resultText, "Digite a média.");

  if (read.requiresAttendance === null) flags["complementary.attendance"] = "O plano não diz se exige presença mínima.";
  else if (read.requiresAttendance && minimumAttendance === null)
    flags["complementary.attendance"] = "O plano exige. Defina a presença mínima na aba Presença.";
  const field = (value: number | null) => (value === null ? "" : gradeFieldText(value));
  return {
    on: true,
    assessmentId,
    from: field(from),
    to: field(to),
    setAverageTo: field(result),
    requiresAttendance: read.requiresAttendance === true && minimumAttendance !== null,
    savedAttendance: null,
  };
}

// ---- The flags that are still true after the student changes something ----

// What each flagged field holds. The components the substitute covers are
// compared without the leaf ids, which change when an assessment is linked.
function fieldValues(state: EditorState): Map<string, string> {
  const { substitute, complementary } = state;
  const covered = state.components.filter(({ id, items }) => [id, ...items.map((item) => item.id)].some((leaf) => substitute.leafIds.includes(leaf)));
  const values: [string, unknown][] = [
    ["scale", state.scale],
    ["passingGrade", state.passingGrade],
    ["substitute.assessment", substitute.assessmentId],
    ["substitute.mode", substitute.mode],
    ["substitute.leaves", covered.map(({ id }) => id)],
    ["substitute.document", substitute.requiresDocument],
    ["complementary.assessment", complementary.assessmentId],
    ["complementary.range", [complementary.from, complementary.to]],
    ["complementary.setAverageTo", complementary.setAverageTo],
    ["complementary.attendance", complementary.requiresAttendance],
  ];
  for (const component of state.components) {
    values.push(
      [componentField(component.id, "name"), component.name],
      [componentField(component.id, "weight"), component.weight],
      [componentField(component.id, "minimum"), component.minimum],
      [componentField(component.id, "links"), component.items.map((item) => item.assessmentId ?? item.name)],
      [componentField(component.id, "aggregation"), component.aggregation],
      [componentField(component.id, "drop"), [component.drops, component.dropCount]],
      ...component.items.map((item): [string, unknown] => [itemField(item.id), item.weight]),
    );
  }
  return new Map(values.map(([field, value]) => [field, JSON.stringify(value)]));
}

// A flag leaves with the field it was on, or when the field changes.
export function remainingFlags(flags: ProposalFlags, before: EditorState, after: EditorState): ProposalFlags {
  const was = fieldValues(before);
  const is = fieldValues(after);
  return Object.fromEntries(Object.entries(flags).filter(([field]) => is.has(field) && is.get(field) === was.get(field)));
}

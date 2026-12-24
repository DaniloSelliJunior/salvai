import { type GradingComponent, type GradingRule, leafIds } from "./rule";

// Averages and situation in a course, from the rule and the grades (docs/especificacao.md,
// section 9). Pure: no database, no clock, and never the AI (principle 3).
//
// Limits (passing grade, minimums, the range of the complementary exam) are
// compared after rounding to 2 decimals, so 5.999999 is 6.

export type GradeEntry = {
  grade: number | null; // null = no grade yet
  maxGrade?: number | null; // absent = the scale of the rule
  missed?: boolean; // the student missed this exam; any grade in it is ignored
};

export type Grades = {
  byId: Record<string, GradeEntry>; // by leaf id (see rule.ts)
  substitute?: GradeEntry | null;
  complementary?: GradeEntry | null;
  // Names of the regular assessments the default rule leaves out because they
  // have no weight: the average cannot close without them.
  withoutWeight?: string[];
};

// Attendance comes from outside the rule: the minimum from
// courses.minimum_attendance, `attended` from attendanceSummary(). `attended`
// is the fraction of the workload the student attended if nothing else is
// missed, so falling below the minimum is final. Null = not known.
export type AttendanceInput = { attended: number | null; minimum: number | null };

export type GradeStatus =
  | "in_progress" // something has no grade yet, or the weights are not all there
  | "at_risk" // failing now, but a substitute or complementary exam can still fix it
  | "passed"
  | "failed" // average below the passing grade, nothing left to do
  | "failed_minimum" // a component below its minimum, nothing left to do
  | "failed_attendance";

export type GradeReasonCode =
  | "no_grades"
  | "weights_open"
  | "weights_sum"
  | "item_weights_sum"
  | "grade_not_in_rule"
  | "missed_counts_zero"
  | "awaiting_substitute"
  | "substitute_used"
  | "substitute_ignored"
  | "substitute_not_higher"
  | "below_minimum"
  | "average_below_passing"
  | "can_recover"
  | "complementary_passed"
  | "complementary_failed"
  | "complementary_ignored"
  | "attendance_below_minimum"
  | "attendance_unknown";

export type GradeReason = { code: GradeReasonCode; message: string; componentId?: string };

export type GradeResult = {
  partialAverage: number | null; // only what has a grade; null without any
  accumulatedPoints: number; // sum of weight x grade
  coveredWeight: number; // how much of the weights has a grade
  finalAverage: number | null; // only when everything has a grade and the weights are closed
  // Why the average cannot close yet, whatever the grades; null = it can.
  openWeights: string | null;
  status: GradeStatus;
  reasons: GradeReason[];
  pendingMinimums: { componentId: string; minimum: number }[];
  // How each component entered the average, for the screen and "Ver conta".
  components: ComponentResult[];
  pendingIds: string[]; // leaves that still need a grade
};

export type ComponentResult = {
  id: string;
  grade: number | null; // of a group: only from the items with a grade
  covered: number; // 0 to 1: how much of the component has a grade
  // Items that count, with the weight inside the group; empty without items.
  used: { id: string; grade: number; weight: number }[];
  dropped: number; // grades left out by dropLowest so far
};

// 2 decimals. The inner step removes the floating point tail first: 1.005 is
// 1.00499999999999989 in binary and would round down.
export const round2 = (value: number) => Math.round(Number((value * 100).toFixed(6))) / 100;

export const gradeText = (value: number) => {
  const text = String(round2(value));
  return (text.includes(".") ? text : `${text}.0`).replace(".", ",");
};
export const gradePercent = (value: number) => `${String(round2(value * 100)).replace(".", ",")}%`;

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });
const MAX_NAMES = 4;

export function nameList(names: string[]): string {
  if (names.length <= MAX_NAMES) return listFormat.format(names);
  return listFormat.format([...names.slice(0, MAX_NAMES), `mais ${names.length - MAX_NAMES}`]);
}

// ------------------------------------------------- are the weights all there?

const sumOf = (weights: number[]) => weights.reduce((total, weight) => total + weight, 0);
const sumIsOne = (weights: number[]) => Math.abs(sumOf(weights) - 1) < 1e-6;

// Weights written with one decimal may miss 100% by rounding: three of 33.3%
// add up to 99.9%.
const WEIGHTS_TOLERANCE = 0.001;

// With one exam of 30%, an average of 7 says nothing about passing: the other
// 70% are not registered. More than 100% closes, in the proportion.
function openWeightsOf(rule: GradingRule, withoutWeight: string[] = []): string | null {
  const sum = sumOf(rule.components.map((component) => component.weight));
  const sentences: string[] = [];
  if (sum < 1 - WEIGHTS_TOLERANCE - 1e-9) {
    const missing = 1 - sum;
    sentences.push(
      `Os pesos cadastrados somam ${gradePercent(sum)}. ${missing < 0.02 - 1e-9 ? "Falta" : "Faltam"} ${gradePercent(missing)} para fechar a média.`,
    );
  }
  if (withoutWeight.length > 0)
    sentences.push(`${nameList(withoutWeight)} ${withoutWeight.length === 1 ? "está" : "estão"} sem peso.`);
  return sentences.length === 0 ? null : sentences.join(" ");
}

// ------------------------------------------------- the grade of each leaf

type Leaves = { values: Map<string, number | null>; reasons: GradeReason[] };

const onScale = (rule: GradingRule, entry: GradeEntry | null | undefined): number | null =>
  entry?.grade == null ? null : (entry.grade / (entry.maxGrade ?? rule.scale)) * rule.scale;

// The missed exam the substitute takes the place of. It is one exam, so it
// covers one absence: the first one, in the order of the rule.
export function missedCoveredBySubstitute(rule: GradingRule, grades: Grades): string | null {
  if (!rule.substituteExam || rule.substituteExam.mode === "replaces_lowest") return null;
  return rule.substituteExam.componentIds.find((id) => grades.byId[id]?.missed) ?? null;
}

// Whether the substitute would take the place of the lowest grade: with
// "replaces_missed_or_lowest", only when no exam was missed.
function substituteReplacesLowest(rule: GradingRule, grades: Grades): boolean {
  const mode = rule.substituteExam?.mode;
  return mode === "replaces_lowest" || (mode === "replaces_missed_or_lowest" && missedCoveredBySubstitute(rule, grades) === null);
}

function resolveLeaves(rule: GradingRule, grades: Grades): Leaves {
  const reasons: GradeReason[] = [];
  const names = leafNames(rule);
  const substitute = onScale(rule, grades.substitute);
  const covered = missedCoveredBySubstitute(rule, grades);
  let used = false;
  let notHigher: string | null = null;

  const values = new Map<string, number | null>();
  for (const id of leafIds(rule)) {
    const entry = grades.byId[id];
    if (!entry?.missed) {
      values.set(id, onScale(rule, entry));
    } else if (id === covered) {
      values.set(id, substitute);
      used = substitute !== null;
      if (!used)
        reasons.push({
          code: "awaiting_substitute",
          componentId: id,
          message:
            `${names.get(id)}: prova perdida, esperando a substitutiva` +
            (rule.substituteExam?.requiresDocument ? " (é preciso apresentar documento)." : "."),
        });
    } else {
      values.set(id, 0);
      reasons.push({ code: "missed_counts_zero", componentId: id, message: `${names.get(id)}: prova perdida, conta como zero.` });
    }
  }

  let replaced = covered;
  if (substitute !== null && rule.substituteExam && substituteReplacesLowest(rule, grades)) {
    for (const id of rule.substituteExam.componentIds) {
      const value = values.get(id) ?? null;
      if (value !== null && (replaced === null || value < values.get(replaced)!)) replaced = id;
    }
    if (replaced !== null) {
      if (rule.substituteExam.onlyIfHigher && round2(substitute) <= round2(values.get(replaced)!)) notHigher = replaced;
      else {
        values.set(replaced, substitute);
        used = true;
      }
    }
  }
  if (used)
    reasons.push({ code: "substitute_used", componentId: replaced!, message: `A substitutiva entrou no lugar de ${names.get(replaced!)}.` });
  else if (notHigher !== null)
    reasons.push({
      code: "substitute_not_higher",
      componentId: notHigher,
      message: `A substitutiva (${gradeText(substitute!)}) não passou a nota de ${names.get(notHigher)} (${gradeText(values.get(notHigher)!)}), que continua valendo.`,
    });
  else if (substitute !== null)
    reasons.push({ code: "substitute_ignored", message: "A nota da substitutiva não entrou: não há prova para ela substituir." });

  for (const [id, entry] of Object.entries(grades.byId)) {
    if (!values.has(id) && entry.grade !== null)
      reasons.push({ code: "grade_not_in_rule", componentId: id, message: `"${id}" tem nota, mas não está na regra de média.` });
  }
  return { values, reasons };
}

export function leafNames(rule: GradingRule): Map<string, string> {
  return new Map(
    rule.components.flatMap((component): [string, string][] =>
      component.items ? component.items.map((item) => [item.id, item.name ?? item.id]) : [[component.id, component.name]],
    ),
  );
}

// ------------------------------------------------------------- averages

type ComponentGrade = {
  component: GradingComponent;
  grade: number | null; // from what has a grade so far
  covered: number; // 0 to 1: how much of the component has a grade
  complete: boolean;
  used: ComponentResult["used"];
  dropped: number;
};

function gradeComponent(component: GradingComponent, values: Leaves["values"]): ComponentGrade {
  if (!component.items) {
    const grade = values.get(component.id) ?? null;
    return { component, grade, covered: grade === null ? 0 : 1, complete: grade !== null, used: [], dropped: 0 };
  }
  const items = component.items.map((item) => ({
    id: item.id,
    grade: values.get(item.id) ?? null,
    weight: component.aggregation === "weighted" ? (item.weight ?? 0) : 1,
  }));
  const graded = items.flatMap(({ id, grade, weight }) => (grade === null ? [] : [{ id, grade, weight }]));
  if (graded.length === 0) return { component, grade: null, covered: 0, complete: false, used: [], dropped: 0 };

  // The lowest grades so far leave, but one always stays. With everything
  // graded this is the exact rule (dropLowest is smaller than the items).
  graded.sort((a, b) => a.grade - b.grade);
  const dropped = graded.splice(0, Math.min(component.dropLowest ?? 0, graded.length - 1));
  const sum = (list: { weight: number }[]) => list.reduce((total, item) => total + item.weight, 0);
  const kept = sum(graded);
  // Drops still to come also leave the total: with one grade of three and one
  // drop, half of the group is covered, not a third. Which item will leave is
  // not known, so it counts as the average weight of the ones without a grade.
  const pending = items.filter((item) => item.grade === null);
  const dropsToCome = (component.dropLowest ?? 0) - dropped.length;
  const toLeave = pending.length === 0 ? 0 : (sum(pending) / pending.length) * dropsToCome;
  return {
    component,
    grade: graded.reduce((total, item) => total + item.grade * item.weight, 0) / kept,
    covered: kept / (sum(items) - sum(dropped) - toLeave),
    complete: items.every((item) => item.grade !== null),
    used: graded,
    dropped: dropped.length,
  };
}

function averageOf(rule: GradingRule, values: Leaves["values"]) {
  const components = rule.components.map((component) => gradeComponent(component, values));
  let points = 0;
  let weight = 0;
  for (const { component, grade, covered } of components) {
    if (grade === null) continue;
    points += component.weight * covered * grade;
    weight += component.weight * covered;
  }
  return {
    components,
    points,
    weight,
    average: weight === 0 ? null : points / weight,
    complete: components.every((component) => component.complete),
    belowMinimum: components.filter(
      ({ component, grade, complete }) =>
        complete && component.minimumGrade !== undefined && round2(grade!) < round2(component.minimumGrade),
    ),
  };
}

// ----------------------------------------------------- can it be fixed?

const enoughAttendance = (minimum: number | null | undefined, attended: number | null) =>
  minimum == null || attended === null || round2(attended * 100) >= round2(minimum * 100);

const inRange = (rule: GradingRule, lowest: number, highest: number) => {
  const [from, to] = rule.complementary!.ifAverageBetween;
  return round2(lowest) <= round2(to) && round2(highest) >= round2(from);
};

// Whether an exam not taken yet can still lead to passing, with the best
// grades in everything that is pending.
function canStillPass(rule: GradingRule, grades: Grades, attended: number | null): boolean {
  const fill = (from: Grades, value: number) => {
    const { values } = resolveLeaves(rule, from);
    return averageOf(rule, new Map([...values].map(([id, grade]) => [id, grade ?? value])));
  };
  const scenarios = [grades];
  if (substituteReplacesLowest(rule, grades) && onScale(rule, grades.substitute) === null)
    scenarios.push({ ...grades, substitute: { grade: rule.scale } });

  const best = scenarios.map((scenario) => fill(scenario, rule.scale));
  if (best.some((result) => result.belowMinimum.length === 0 && round2(result.average!) >= round2(rule.passingGrade))) return true;

  const complementary = rule.complementary;
  return (
    complementary !== undefined &&
    onScale(rule, grades.complementary) === null &&
    round2(complementary.onPass.setAverageTo) >= round2(rule.passingGrade) &&
    enoughAttendance(complementary.minimumAttendance, attended) &&
    inRange(rule, fill(grades, 0).average!, Math.max(...best.map((result) => result.average!)))
  );
}

// ---------------------------------------------------------------- result

export function computeGrades(rule: GradingRule, grades: Grades, attendance?: AttendanceInput): GradeResult {
  const attended = attendance?.attended ?? null;
  const minimumAttendance = attendance?.minimum ?? null;
  const { values, reasons } = resolveLeaves(rule, grades);
  const result = averageOf(rule, values);
  const { components, belowMinimum, complete } = result;

  const sumText = (weights: number[]) => gradePercent(sumOf(weights));
  const weights = rule.components.map((component) => component.weight);
  const openWeights = openWeightsOf(rule, grades.withoutWeight);
  if (openWeights !== null) reasons.push({ code: "weights_open", message: openWeights });
  else if (!sumIsOne(weights))
    reasons.push({
      code: "weights_sum",
      message: `Os pesos somam ${sumText(weights)}, não 100%. A média foi calculada na proporção dos pesos.`,
    });
  for (const component of rule.components) {
    if (component.aggregation !== "weighted") continue;
    const itemWeights = component.items!.map((item) => item.weight!);
    if (!sumIsOne(itemWeights))
      reasons.push({
        code: "item_weights_sum",
        componentId: component.id,
        message: `Os pesos dentro de ${component.name} somam ${sumText(itemWeights)}, não 100%. A nota foi calculada na proporção dos pesos.`,
      });
  }
  if (result.average === null) reasons.push({ code: "no_grades", message: "Nenhuma avaliação tem nota ainda." });
  for (const { component, grade } of belowMinimum)
    reasons.push({
      code: "below_minimum",
      componentId: component.id,
      message: `${component.name}: nota ${gradeText(grade!)}, abaixo do mínimo de ${gradeText(component.minimumGrade!)}.`,
    });

  let finalAverage = complete && openWeights === null ? round2(result.average!) : null;
  const passes = (average: number) => average >= round2(rule.passingGrade);
  let fixedByComplementary = false;
  const complementaryGrade = onScale(rule, grades.complementary);
  if (complementaryGrade !== null) {
    const allowed =
      rule.complementary !== undefined &&
      finalAverage !== null &&
      (!passes(finalAverage) || belowMinimum.length > 0) &&
      inRange(rule, finalAverage, finalAverage) &&
      enoughAttendance(rule.complementary.minimumAttendance, attended);
    if (!allowed) {
      reasons.push({ code: "complementary_ignored", message: "A nota da recuperação não entrou: ela não se aplica a esta situação." });
    } else if (passes(round2(complementaryGrade))) {
      const before = finalAverage!;
      finalAverage = round2(rule.complementary!.onPass.setAverageTo);
      fixedByComplementary = passes(finalAverage);
      reasons.push({
        code: "complementary_passed",
        message: `A recuperação levou a média final de ${gradeText(before)} para ${gradeText(finalAverage)}.`,
      });
    } else {
      reasons.push({
        code: "complementary_failed",
        message: `Nota ${gradeText(complementaryGrade)} na recuperação, abaixo de ${gradeText(rule.passingGrade)}: a média final continua ${gradeText(finalAverage!)}.`,
      });
    }
  }

  if (attended === null && (minimumAttendance !== null || rule.complementary?.minimumAttendance !== undefined))
    reasons.push({ code: "attendance_unknown", message: "A frequência não foi informada: a situação considera só as notas." });

  const status = ((): GradeStatus => {
    if (!enoughAttendance(minimumAttendance, attended)) {
      reasons.push({
        code: "attendance_below_minimum",
        message: `Frequência de ${gradePercent(attended!)}, abaixo do mínimo de ${gradePercent(minimumAttendance!)}.`,
      });
      return "failed_attendance";
    }
    // Neither "Aprovado" nor any "Reprovado por nota" on part of the weights.
    if (openWeights !== null) return "in_progress";
    if (fixedByComplementary) return "passed";
    if (belowMinimum.length === 0) {
      if (finalAverage === null) return "in_progress";
      if (passes(finalAverage)) return "passed";
      reasons.push({
        code: "average_below_passing",
        message: `Média final ${gradeText(finalAverage)}, abaixo de ${gradeText(rule.passingGrade)}.`,
      });
    }
    if (canStillPass(rule, grades, attended)) {
      reasons.push({ code: "can_recover", message: "Ainda dá para passar com a substitutiva ou a recuperação." });
      return "at_risk";
    }
    return belowMinimum.length > 0 ? "failed_minimum" : "failed";
  })();

  return {
    partialAverage: result.average === null ? null : round2(result.average),
    accumulatedPoints: round2(result.points),
    coveredWeight: Math.round(result.weight * 1e4) / 1e4,
    finalAverage,
    openWeights,
    status,
    reasons,
    pendingMinimums: components.flatMap(({ component, complete: done }) =>
      component.minimumGrade !== undefined && !done ? [{ componentId: component.id, minimum: component.minimumGrade }] : [],
    ),
    components: components.map(({ component, grade, covered, used, dropped }) => ({ id: component.id, grade, covered, used, dropped })),
    pendingIds: [...values].flatMap(([id, grade]) => (grade === null ? [id] : [])),
  };
}

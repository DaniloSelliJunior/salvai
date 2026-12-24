import type { AssessmentKind } from "../schemas";
import { type AttendanceInput, type GradeResult, computeGrades, gradePercent, gradeText, leafNames, nameList, round2 } from "./compute-grades";
import { gradeInputText } from "./grade-text";
import { neededGrade } from "./needed-grade";
import { type GradingComponent, type GradingRule, leafIds } from "./rule";
import { gradeExplanation } from "./status-labels";
import { type GradedAssessment, leafIdOf, toGrades } from "./to-grades";

// What the "Notas" screen shows (docs/especificacao.md, section 7.6), from the rule and
// the assessments. Pure: every number comes from computeGrades() and
// neededGrade(); here they only become rows and sentences.

export type ViewAssessment = GradedAssessment & {
  kind: AssessmentKind;
  date: string | null;
};

// The assessment behind a row, as the grade field needs it.
export type RowAssessment = {
  id: string;
  gradeInput: string; // "7,5" or ""
  max: number;
  missed: boolean;
  canBeMissed: boolean; // only a regular exam
};

export type GradeRow = {
  key: string;
  name: string;
  weightText: string;
  minimumText: string | null; // "4,0"
  note: string | null;
  date: string | null;
  // Null: a group, or a component of the rule without an assessment yet.
  assessment: RowAssessment | null;
};

// A component and, when it is a group, its items.
export type GradeRowGroup = { row: GradeRow; items: GradeRow[] | null; partialText: string | null };

export type GradesSummary = {
  complete: boolean; // the average is final: every grade is in and the weights are closed
  allGraded: boolean; // nothing is waiting for a grade
  averageLabel: string;
  averageText: string | null; // null = nothing graded yet
  pointsText: string;
  status: GradeResult["status"];
  explanation: string; // starts with openWeights, when there is one
  openWeights: string | null; // "Os pesos cadastrados somam 30%. Faltam 70%..."
  neededText: string | null;
  calculation: string[]; // "Ver conta", one line each; empty without grades
};

export type GradesView = { summary: GradesSummary | null; groups: GradeRowGroup[] };

// One decimal, unless rounding would seem to cross the passing grade: 5.96
// fails, and must not show as "6,0".
export function averageText(average: number, passingGrade: number): string {
  const short = Math.round(round2(average) * 10) / 10;
  return gradeText(short >= passingGrade === round2(average) >= passingGrade ? short : average);
}

// The next assessments with a date, today included, the soonest first.
export function nextAssessments<T extends { date: string | null }>(assessments: readonly T[], today: string, limit = 3) {
  return assessments
    .filter((assessment): assessment is T & { date: string } => assessment.date !== null && assessment.date >= today)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, limit);
}

export function buildGradesView(
  rule: GradingRule | null,
  assessments: readonly ViewAssessment[],
  isDefaultRule: boolean,
  attendance?: AttendanceInput,
): GradesView {
  const result = rule && computeGrades(rule, toGrades(assessments, isDefaultRule), attendance);
  return {
    summary: rule && result && buildSummary(rule, result, assessments, isDefaultRule, attendance),
    groups: buildGroups(rule, result, assessments, isDefaultRule),
  };
}

// ---------------------------------------------------------------- summary

function buildSummary(
  rule: GradingRule,
  result: GradeResult,
  assessments: readonly ViewAssessment[],
  isDefaultRule: boolean,
  attendance: AttendanceInput | undefined,
): GradesSummary {
  const complete = result.finalAverage !== null;
  const average = result.finalAverage ?? result.partialAverage;
  const totalWeight = rule.components.reduce((total, component) => total + component.weight, 0);
  const names = leafNames(rule);
  const missed = new Set(assessments.flatMap((a) => (a.missed ? [leafIdOf(a, isDefaultRule)] : [])));
  const missing = result.pendingIds.map((id) => (missed.has(id) ? `a substitutiva de ${names.get(id)}` : names.get(id)!));
  const points = `Já vale ${gradeText(result.accumulatedPoints)} pontos de ${gradeInputText(round2(totalWeight * rule.scale))}`;
  return {
    complete,
    allGraded: result.pendingIds.length === 0,
    averageLabel: complete ? "Média final" : "Média parcial (só o que já tem nota)",
    averageText: average === null ? null : averageText(average, rule.passingGrade),
    pointsText: complete
      ? "Todas as notas já entraram na conta."
      : missing.length === 0
        ? points
        : `${points} · ${missing.length === 1 ? "falta" : "faltam"} ${nameList(missing)}`,
    status: result.status,
    explanation: gradeExplanation(rule, result),
    openWeights: result.openWeights,
    neededText: neededText(rule, result, assessments, isDefaultRule, attendance),
    calculation: calculation(rule, result),
  };
}

function neededText(
  rule: GradingRule,
  result: GradeResult,
  assessments: readonly ViewAssessment[],
  isDefaultRule: boolean,
  attendance: AttendanceInput | undefined,
): string | null {
  // Nothing left to grade, or no grade can change the situation.
  if (result.pendingIds.length === 0 || result.status === "failed_attendance") return null;
  // Part of the weights is unknown: any number here would be a guess.
  if (result.openWeights !== null) return null;
  const target = gradeText(rule.passingGrade);
  const grades = toGrades(assessments, isDefaultRule);
  const needed = neededGrade(rule, grades, result.pendingIds, attendance);
  if (!needed.possible)
    return (
      `Não é possível fechar com média ${target} só com o que falta, mesmo com ${gradeInputText(rule.scale)} em tudo.` +
      (rule.complementary && grades.complementary?.grade == null ? " A recuperação não entra nesta conta." : "")
    );
  if (needed.grade === 0) return `Qualquer nota no que falta já fecha com média ${target}.`;
  return `Para fechar com média ${target}, tirando a mesma nota em tudo que falta, você precisa de ${gradeText(needed.grade)}.`;
}

function calculation(rule: GradingRule, result: GradeResult): string[] {
  if (result.partialAverage === null) return [];
  const byId = new Map(rule.components.map((component) => [component.id, component]));
  const lines: string[] = [];
  for (const { id, grade, used, dropped } of result.components) {
    if (used.length === 0) continue;
    const { name, aggregation } = byId.get(id)!;
    const sum =
      aggregation === "weighted"
        ? divided(used.map((item) => `${gradeText(item.grade)} × ${gradePercent(item.weight)}`), used.reduce((t, item) => t + item.weight, 0))
        : used.length === 1
          ? null
          : `(${used.map((item) => gradeText(item.grade)).join(" + ")}) ÷ ${used.length}`;
    const left = dropped === 0 ? "" : dropped === 1 ? " (a menor nota ficou de fora)" : ` (as ${dropped} menores notas ficaram de fora)`;
    lines.push(`${name}: ${sum === null ? "" : `${sum} = `}${gradeText(grade!)}${left}`);
  }
  const terms = result.components.flatMap(({ id, grade, covered }) =>
    grade === null ? [] : [`${gradeText(grade)} × ${gradePercent(byId.get(id)!.weight * covered)}`],
  );
  const exact = gradeText(result.partialAverage);
  const shown = averageText(result.partialAverage, rule.passingGrade);
  lines.push(
    `Média: ${divided(terms, result.coveredWeight)} = ${exact}${shown === exact ? "" : `, que aparece como ${shown}`}`,
  );
  if (result.finalAverage !== null && result.finalAverage !== result.partialAverage)
    lines.push(`Depois da recuperação: ${gradeText(result.finalAverage)}`);
  return lines;
}

const divided = (terms: string[], weight: number) =>
  Math.abs(weight - 1) < 1e-6 ? terms.join(" + ") : `(${terms.join(" + ")}) ÷ ${gradePercent(weight)}`;

// ------------------------------------------------------------------- rows

function buildGroups(
  rule: GradingRule | null,
  result: GradeResult | null,
  assessments: readonly ViewAssessment[],
  isDefaultRule: boolean,
): GradeRowGroup[] {
  const scale = rule?.scale ?? 10;
  const byLeaf = new Map(
    assessments.flatMap((a): [string, ViewAssessment][] => {
      const id = leafIdOf(a, isDefaultRule);
      return a.role === "regular" && id !== null ? [[id, a]] : [];
    }),
  );
  const leaves = new Set(rule ? leafIds(rule) : []);
  const shown = new Set<string>();

  const leafRow = (id: string, name: string, weightText: string, minimumGrade?: number): GradeRow => {
    const assessment = leaves.has(id) ? byLeaf.get(id) : undefined;
    if (assessment) shown.add(assessment.id);
    return {
      key: id,
      name,
      weightText,
      minimumText: minimumGrade === undefined ? null : gradeText(minimumGrade),
      note: assessment ? null : "Sem avaliação cadastrada para esta parte da regra.",
      date: assessment?.date ?? null,
      assessment: assessment ? rowAssessment(assessment, scale) : null,
    };
  };

  const groups = (rule?.components ?? []).map((component): GradeRowGroup => {
    const row = leafRow(component.id, component.name, gradePercent(component.weight), component.minimumGrade);
    if (!component.items) return { row, items: null, partialText: null };
    const grade = result?.components.find(({ id }) => id === component.id)?.grade ?? null;
    return {
      row: { ...row, note: groupNote(component) },
      items: component.items.map((item) =>
        leafRow(
          item.id,
          item.name ?? byLeaf.get(item.id)?.name ?? item.id,
          component.aggregation === "weighted" ? `${gradePercent(item.weight!)} do grupo` : "peso igual",
        ),
      ),
      partialText: grade === null ? null : gradeText(grade),
    };
  });

  // What the rule does not weigh, always in sight: it has no silent effect.
  const others = assessments.filter((assessment) => !shown.has(assessment.id));
  return [
    ...groups,
    ...others.map((assessment): GradeRowGroup => ({
      row: {
        key: assessment.id,
        name: assessment.name,
        weightText: assessment.role !== "regular" ? "—" : assessment.weight === null ? "sem peso" : gradePercent(assessment.weight),
        minimumText: null,
        note: outsideNote(assessment, isDefaultRule),
        date: assessment.date,
        assessment: rowAssessment(assessment, scale),
      },
      items: null,
      partialText: null,
    })),
  ];
}

// True when removing the assessment leaves a hole in the rule the student
// saved: one of its parts, its substitute or its recovery.
export function inSavedRule(rule: GradingRule | null, isDefaultRule: boolean, { role, ruleKey }: ViewAssessment): boolean {
  if (!rule || isDefaultRule) return false;
  if (role === "substitute") return rule.substituteExam != null;
  if (role === "complementary") return rule.complementary != null;
  return ruleKey !== null && leafIds(rule).includes(ruleKey);
}

function rowAssessment(assessment: ViewAssessment, scale: number): RowAssessment {
  return {
    id: assessment.id,
    gradeInput: gradeInputText(assessment.grade),
    max: assessment.maxGrade ?? scale,
    // An exam marked as missed that became the substitute has a grade again.
    missed: assessment.missed && assessment.role === "regular",
    canBeMissed: assessment.kind === "exam" && assessment.role === "regular",
  };
}

function groupNote(component: GradingComponent): string {
  const how = component.aggregation === "weighted" ? "Cada item com o seu peso" : "Média simples dos itens";
  if (!component.dropLowest) return `${how}.`;
  return `${how}, sem ${component.dropLowest === 1 ? "a menor nota" : `as ${component.dropLowest} menores notas`}.`;
}

function outsideNote(assessment: ViewAssessment, isDefaultRule: boolean): string {
  if (assessment.role === "substitute") return "Substitutiva: só entra quando a regra permite.";
  if (assessment.role === "complementary") return "Recuperação: só entra quando a regra permite.";
  return isDefaultRule ? "Fora da média: falta o peso." : "Fora da média: a regra não cita esta avaliação.";
}

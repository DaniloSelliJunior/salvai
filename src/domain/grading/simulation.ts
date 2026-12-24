import type { ViewAssessment, GradesSummary } from "./grades-view";
import { type GradeTextReading, parseGradeText } from "./grade-text";
import { leafNames } from "./compute-grades";
import type { GradingRule } from "./rule";
import { leafIdOf } from "./to-grades";

// "Simular nota" (docs/especificacao.md, sections 7.6 and 9): which grades the student
// can try, and how what was typed becomes the list buildGradesView() takes.
// Pure, runs in the browser and never saves. No average is computed here.

export type SimulationField = {
  id: string; // of the assessment in `Simulation.assessments`
  max: number;
  registered: boolean; // false: the rule expects it, but it has no assessment
};

export type Simulation = {
  // The real assessments, untouched, and a stand-in without a grade for each
  // part of the rule that has none.
  assessments: ViewAssessment[];
  fields: SimulationField[];
};

const EXAMS = [
  { role: "substitute", name: "Substitutiva" },
  { role: "complementary", name: "Recuperação" },
] as const;

export function startSimulation({
  rule,
  assessments,
  isDefaultRule,
}: {
  rule: GradingRule | null;
  assessments: readonly ViewAssessment[];
  isDefaultRule: boolean;
}): Simulation {
  const all = [...assessments];
  const fields: SimulationField[] = [];
  if (!rule) return { assessments: all, fields };

  // An assessment that exists gets a field; a missing one, a stand-in too.
  const open = (existing: ViewAssessment | undefined, standIn: Pick<ViewAssessment, "id" | "name" | "role" | "ruleKey">) => {
    if (!existing) all.push({ kind: "exam", weight: null, grade: null, maxGrade: null, missed: false, date: null, ...standIn });
    fields.push({ id: existing?.id ?? standIn.id, max: existing?.maxGrade ?? rule.scale, registered: existing !== undefined });
  };

  for (const [leaf, name] of leafNames(rule)) {
    const found = assessments.find((a) => a.role === "regular" && leafIdOf(a, isDefaultRule) === leaf);
    // A missed exam stays missed: what can be tried is the substitute.
    if (found && (found.missed || found.grade !== null)) continue;
    open(found, { id: `simulated:${leaf}`, name, role: "regular", ruleKey: leaf });
  }
  for (const { role, name } of EXAMS) {
    if (!(role === "substitute" ? rule.substituteExam : rule.complementary)) continue;
    const found = assessments.filter((a) => a.role === role);
    if (found.some((a) => a.grade !== null)) continue;
    open(found[0], { id: `simulated-exam:${role}`, name, role, ruleKey: null });
  }
  return { assessments: all, fields };
}

// The assessments with the typed grades, and the message of each field that
// is not a grade: that one stays without a grade. Copies, never changes, the
// assessments it receives.
export function applySimulation(
  { assessments, fields }: Simulation,
  typed: Readonly<Record<string, string>>,
): { assessments: ViewAssessment[]; errors: Record<string, string> } {
  const grades = new Map<string, number | null>();
  const errors: Record<string, string> = {};
  for (const { id, max } of fields) {
    const reading = readTyped(typed[id] ?? "", max);
    if (reading.ok) grades.set(id, reading.grade);
    else errors[id] = reading.message;
  }
  return {
    assessments: assessments.map((a) => (grades.has(a.id) ? { ...a, grade: grades.get(a.id)! } : a)),
    errors,
  };
}

// The result follows every key: "7," on the way to "7,5" is still 7, not an
// error. The rest is the rule of the real field.
const readTyped = (text: string, max: number): GradeTextReading =>
  parseGradeText(text.trim().replace(/^(\d+)[.,]$/, "$1"), max);

// What the simulation says about passing; null while a grade or a weight is
// missing. Failing by absence does not depend on the weights.
export function simulationVerdict({ complete, allGraded, status }: Pick<GradesSummary, "complete" | "allGraded" | "status">): string | null {
  if (!complete && !(allGraded && status === "failed_attendance")) return null;
  switch (status) {
    case "passed":
      return "Você passaria";
    case "at_risk":
      return "Você ficaria em risco: ainda haveria recurso";
    case "failed_attendance":
      return "Você reprovaria por falta";
    case "failed":
    case "failed_minimum":
      return "Você não passaria";
    case "in_progress": // never with everything graded
      return null;
  }
}

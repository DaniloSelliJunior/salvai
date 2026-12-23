import type { GradeEntry, Grades } from "./compute-grades";

export type GradedAssessment = {
  id: string;
  name: string;
  weight: number | null;
  role: "regular" | "substitute" | "complementary";
  ruleKey: string | null;
  grade: number | null;
  maxGrade: number | null;
  missed: boolean;
};

// How the rule names an assessment: its rule_key or, in the default rule
// (default-rule.ts), its own id. Null = the rule does not know it.
export const leafIdOf = (assessment: Pick<GradedAssessment, "id" | "ruleKey">, isDefaultRule: boolean) =>
  isDefaultRule ? assessment.id : assessment.ruleKey;

// The assessments of a course as computeGrades() takes them.
export function toGrades(assessments: readonly GradedAssessment[], isDefaultRule: boolean): Grades {
  const entry = ({ grade, maxGrade, missed }: GradedAssessment): GradeEntry => ({ grade, maxGrade, missed });
  const byRole = (role: GradedAssessment["role"]) => {
    const all = assessments.filter((assessment) => assessment.role === role);
    const found = all.find((assessment) => assessment.grade !== null) ?? all[0];
    return found ? entry(found) : null;
  };
  return {
    byId: Object.fromEntries(
      assessments.flatMap((assessment): [string, GradeEntry][] => {
        const id = leafIdOf(assessment, isDefaultRule);
        return assessment.role === "regular" && id !== null ? [[id, entry(assessment)]] : [];
      }),
    ),
    substitute: byRole("substitute"),
    complementary: byRole("complementary"),
    // A saved rule has its own weights.
    withoutWeight: isDefaultRule ? assessments.flatMap((a) => (a.role === "regular" && a.weight === null ? [a.name] : [])) : [],
  };
}

import { type AttendanceInput, type Grades, computeGrades, missedCoveredBySubstitute } from "./compute-grades";
import { type GradingRule, leafIds } from "./rule";

export type NeededGrade = { possible: true; grade: number } | { possible: false };

// "Quanto preciso": the lowest grade, the same in every pending assessment,
// that passes the course. It tries 0, 0.1, 0.2... up to the scale with
// computeGrades(), so minimums, dropped grades, substitute and attendance
// follow the same rule. The grade is on the rule's scale.
//
// - An assessment without a grade that is not in `pendingIds` counts as zero.
// - An id that already has a grade is left alone: with nothing pending, the
//   answer is 0 (already passed) or "not possible".
// - A missed exam waiting for the substitute is pending: its grade is the
//   substitute's.
// - The complementary exam is not counted on: it only exists after the final
//   average.
// - With the weights still open (GradeResult.openWeights) nothing passes, and
//   the answer is "not possible": the screen does not ask.
export function neededGrade(
  rule: GradingRule,
  grades: Grades,
  pendingIds: readonly string[],
  attendance?: AttendanceInput,
): NeededGrade {
  const leaves = leafIds(rule);
  const unknown = pendingIds.find((id) => !leaves.includes(id));
  if (unknown !== undefined) throw new Error(`Avaliação fora da regra de média: ${unknown}`);

  const covered = missedCoveredBySubstitute(rule, grades);
  const withGrade = (grade: number): Grades => {
    const filled: Grades = { ...grades, byId: { ...grades.byId } };
    for (const id of leaves) {
      const entry = { grade: pendingIds.includes(id) ? grade : 0 };
      if (id === covered) filled.substitute = grades.substitute?.grade == null ? entry : grades.substitute;
      else if (!grades.byId[id]?.missed && grades.byId[id]?.grade == null) filled.byId[id] = entry;
    }
    return filled;
  };

  const steps = Math.floor(rule.scale * 10 + 1e-9);
  for (let step = 0; step <= steps; step++) {
    const grade = step / 10;
    if (computeGrades(rule, withGrade(grade), attendance).status === "passed") return { possible: true, grade };
  }
  return { possible: false };
}

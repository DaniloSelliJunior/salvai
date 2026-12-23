import { notFound } from "next/navigation";
import { RuleEditor } from "@/components/grades/rule-editor/rule-editor";
import { PageBody } from "@/components/layout/page-header";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { findUserTerm } from "@/db/materials";
import { getCurrentUser } from "@/db/users";

// The editor of the grading rule, inside the "Notas" tab.
export default async function GradingRulePage({ params }: PageProps<"/terms/[termId]/courses/[courseId]/grades/rule">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const found = findCourseGrades(db, user.id, courseId);
  const term = findUserTerm(db, user.id, termId);
  if (!found || !term || found.course.termId !== term.id) notFound();

  return (
    <PageBody>
      <RuleEditor
        courseId={courseId}
        gradesHref={`/terms/${termId}/courses/${courseId}/grades`}
        rule={found.rule}
        isDefaultRule={found.isDefaultRule}
        savedRuleInvalid={found.savedRuleInvalid}
        assessments={found.assessments.map(({ id, name, kind, role, ruleKey, date, weight }) => ({ id, name, kind, role, ruleKey, date, weight }))}
        minimumAttendance={found.minimumAttendance}
        planRule={found.planRule}
      />
    </PageBody>
  );
}

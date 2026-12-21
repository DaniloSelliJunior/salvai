import { notFound } from "next/navigation";
import { CourseGrades } from "@/components/grades/course-grades";
import { PageBody } from "@/components/layout/page-header";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { findUserTerm } from "@/db/materials";
import { getCurrentUser } from "@/db/users";
import { courseAttendance } from "@/domain/attendance-view";
import { localIsoDate } from "@/domain/current-term";

// "Notas" of a course: the average, the situation and one
// assessment per row, with its grade and the buttons to change it.
export default async function CourseGradesPage({ params }: PageProps<"/terms/[termId]/courses/[courseId]/grades">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const found = findCourseGrades(db, user.id, courseId);
  const term = findUserTerm(db, user.id, termId);
  if (!found || !term || found.course.termId !== term.id) notFound();

  return (
    <PageBody>
      <CourseGrades
        courseId={courseId}
        gradesHref={`/terms/${termId}/courses/${courseId}/grades`}
        term={{ startDate: term.startDate, endDate: term.endDate }}
        assessments={found.assessments}
        rule={found.rule}
        isDefaultRule={found.isDefaultRule}
        savedRuleInvalid={found.savedRuleInvalid}
        planRule={found.planRule}
        attendance={courseAttendance(found, localIsoDate()).input}
      />
    </PageBody>
  );
}

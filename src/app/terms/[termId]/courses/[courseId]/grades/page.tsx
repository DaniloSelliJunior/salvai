import { notFound } from "next/navigation";
import { CourseGrades } from "@/components/grades/course-grades";
import { PageBody } from "@/components/layout/page-header";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { getCurrentUser } from "@/db/users";
import { courseAttendance } from "@/domain/attendance-view";
import { localIsoDate } from "@/domain/current-term";

// "Notas" of a course: the average, the situation and one grade per row.
export default async function CourseGradesPage({ params }: PageProps<"/terms/[termId]/courses/[courseId]/grades">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const found = findCourseGrades(await getDb(), user.id, courseId);
  if (!found || found.course.termId !== termId) notFound();

  return (
    <PageBody>
      <CourseGrades
        courseHref={`/terms/${termId}/courses/${courseId}`}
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

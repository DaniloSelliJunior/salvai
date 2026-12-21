import { notFound } from "next/navigation";
import { AttendanceCard } from "@/components/grades/attendance-card";
import { PageBody } from "@/components/layout/page-header";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { getCurrentUser } from "@/db/users";
import { courseAttendance } from "@/domain/attendance-view";
import { localIsoDate } from "@/domain/current-term";

// "Presença" of a course: the workload, the limit and every lesson.
export default async function CourseAttendancePage({ params }: PageProps<"/terms/[termId]/courses/[courseId]/attendance">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const found = findCourseGrades(await getDb(), user.id, courseId);
  if (!found || found.course.termId !== termId) notFound();

  return (
    <PageBody>
      <AttendanceCard
        courseId={courseId}
        courseHref={`/terms/${termId}/courses/${courseId}`}
        settings={{ workloadHours: found.workloadHours, minimumAttendance: found.minimumAttendance }}
        view={courseAttendance(found, localIsoDate()).view}
      />
    </PageBody>
  );
}

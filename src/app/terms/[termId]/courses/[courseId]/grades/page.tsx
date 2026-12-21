import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, UserRound } from "lucide-react";
import { isUuid } from "@/actions/form-state";
import { CourseBadge } from "@/components/courses/course-badge";
import { AttendanceCard } from "@/components/grades/attendance-card";
import { CourseGrades } from "@/components/grades/course-grades";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { findCourseGrades } from "@/db/grades";
import { listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { attendanceSummary } from "@/domain/attendance";
import { buildAttendanceView } from "@/domain/attendance-view";
import { localIsoDate } from "@/domain/current-term";
import { cn } from "@/lib/utils";

// "Notas" of a course: the average, the situation, one grade per row
// and the attendance, lesson by lesson.
export default async function CourseGradesPage({ params }: PageProps<"/terms/[termId]/courses/[courseId]/grades">) {
  const { termId, courseId } = await params;
  if (!isUuid(courseId)) notFound();
  const user = await getCurrentUser();
  const db = await getDb();
  const found = findCourseGrades(db, user.id, courseId);
  if (!found || found.course.termId !== termId) notFound();
  const { course, workloadHours, minimumAttendance, lessons } = found;

  const position = listTermCourses(db, termId).findIndex((other) => other.id === course.id);
  const today = localIsoDate();
  const attendance = attendanceSummary({ workloadHours, minimumAttendance, lessons, today });
  const courseHref = `/terms/${termId}/courses/${course.id}`;

  return (
    <>
      <PageHeader
        title={`${course.name} · Notas`}
        description={
          <span className="flex items-center gap-1.5">
            <UserRound className="size-4" aria-hidden />
            {course.professor ?? "Professor não informado"}
          </span>
        }
        before={<CourseBadge name={course.name} position={position} size="lg" />}
        actions={
          <Link href={courseHref} className={cn(buttonVariants({ variant: "outline" }))}>
            <ArrowLeft />
            Voltar para a disciplina
          </Link>
        }
      />
      <PageBody>
        <CourseGrades
          courseHref={courseHref}
          assessments={found.assessments}
          rule={found.rule}
          isDefaultRule={found.isDefaultRule}
          savedRuleInvalid={found.savedRuleInvalid}
          planRule={found.planRule}
          attendance={{ attended: attendance.known ? attendance.attendance : null, minimum: minimumAttendance }}
        />
        <AttendanceCard
          courseId={course.id}
          courseHref={courseHref}
          settings={{ workloadHours, minimumAttendance }}
          view={buildAttendanceView({ summary: attendance, lessons, today, workloadHours, minimumAttendance })}
        />
      </PageBody>
    </>
  );
}

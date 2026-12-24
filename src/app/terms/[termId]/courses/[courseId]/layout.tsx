import { notFound } from "next/navigation";
import { UserRound } from "lucide-react";
import { CourseBadge } from "@/components/courses/course-badge";
import { CourseEditor } from "@/components/courses/course-editor";
import { CourseTabs } from "@/components/courses/course-tabs";
import { PageHeader } from "@/components/layout/page-header";
import { UploadDialog } from "@/components/materials/upload-dialog";
import { aiConfigured } from "@/config";
import { getDb } from "@/db";
import { courseContents } from "@/db/course-edits";
import { findUserCourse, listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";

// The header and the tabs every screen of a course shares. The pages check
// the owner and the term again: a layout does not run on every navigation.
export default async function CourseLayout({ children, params }: LayoutProps<"/terms/[termId]/courses/[courseId]">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const course = findUserCourse(db, user.id, courseId);
  if (!course || course.termId !== termId) notFound();
  const courses = listTermCourses(db, termId);

  return (
    <>
      <PageHeader
        title={course.name}
        description={
          <span className="flex items-center gap-1.5">
            <UserRound className="size-4" aria-hidden />
            {course.professor ?? "Professor não informado"}
          </span>
        }
        before={<CourseBadge name={course.name} position={courses.findIndex((c) => c.id === course.id)} size="lg" />}
        actions={
          <>
            <CourseEditor
              course={{ id: course.id, name: course.name, professor: course.professor }}
              contents={courseContents(db, course.id)}
            />
            <UploadDialog termId={termId} courses={courses} aiConfigured={aiConfigured()} defaultCourseId={course.id} />
          </>
        }
      />
      <CourseTabs courseHref={`/terms/${termId}/courses/${course.id}`} />
      {children}
    </>
  );
}

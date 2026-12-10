import { notFound } from "next/navigation";
import { renameCourseAction } from "@/actions/courses";
import { CourseDot } from "@/components/courses/course-dot";
import { RenameDialog } from "@/components/forms/rename-dialog";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { UploadDialog } from "@/components/materials/upload-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getDb } from "@/db";
import { findUserCourse, listCourseMaterials, listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";

export default async function CoursePage({ params }: PageProps<"/terms/[termId]/courses/[courseId]">) {
  const { termId, courseId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const course = findUserCourse(db, user.id, courseId);
  if (!course || course.termId !== termId) notFound();
  const courses = listTermCourses(db, termId);
  const position = courses.findIndex((c) => c.id === course.id);
  const materials = listCourseMaterials(db, course.id);

  return (
    <>
      <PageHeader
        title={course.name}
        description={course.professor ?? undefined}
        before={<CourseDot position={position} className="size-3.5" />}
        actions={
          <>
            <RenameDialog
              action={renameCourseAction.bind(null, course.id)}
              currentName={course.name}
              what="disciplina"
            />
            <UploadDialog termId={termId} courses={courses} defaultCourseId={course.id} />
          </>
        }
      />
      <PageBody>
        {/* Only "Materiais" in stage 1; the other tabs come with their stages. */}
        <Tabs defaultValue="materials">
          <TabsList>
            <TabsTrigger value="materials">Materiais</TabsTrigger>
          </TabsList>
          <TabsContent value="materials" className="pt-2">
            <MaterialList materials={materials} empty="Nenhum material nesta disciplina ainda." />
          </TabsContent>
        </Tabs>
      </PageBody>
    </>
  );
}

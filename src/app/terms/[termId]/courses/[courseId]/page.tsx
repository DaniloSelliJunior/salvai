import { notFound } from "next/navigation";
import { Files, UserRound } from "lucide-react";
import { renameCourseAction } from "@/actions/courses";
import { CourseBadge } from "@/components/courses/course-badge";
import { RenameDialog } from "@/components/forms/rename-dialog";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, PageHeader, SectionTitle } from "@/components/layout/page-header";
import { UploadDialog } from "@/components/materials/upload-dialog";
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
        description={
          <span className="flex items-center gap-1.5">
            <UserRound className="size-4" aria-hidden />
            {course.professor ?? "Professor não informado"}
          </span>
        }
        before={<CourseBadge name={course.name} position={position} size="lg" />}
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
        {/* Only the materials in stage 1. Tabs (Visão geral, Notas, Tópicos...)
            come back when there is a second one; a single tab looked like a
            stray button. */}
        <section className="grid gap-4">
          <SectionTitle count={materials.length} icon={<Files />}>
            Materiais
          </SectionTitle>
          <MaterialList
            materials={materials}
            empty="Nenhum material nesta disciplina ainda"
            emptyHint='Slides, listas e fotos do quadro entram aqui. Use "Enviar arquivo".'
          />
        </section>
      </PageBody>
    </>
  );
}

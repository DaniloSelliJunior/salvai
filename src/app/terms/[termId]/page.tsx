import { notFound } from "next/navigation";
import { BookOpen, FolderOpen } from "lucide-react";
import { CourseCard, NewCourseCard } from "@/components/courses/course-card";
import { EmptyState } from "@/components/layout/empty-state";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, PageHeader, SectionTitle } from "@/components/layout/page-header";
import { UploadDialog } from "@/components/materials/upload-dialog";
import { TermEditor } from "@/components/terms/term-editor";
import { TermProgressCard } from "@/components/terms/term-progress-card";
import { aiConfigured } from "@/config";
import { getDb } from "@/db";
import { withReadings } from "@/db/ai-jobs";
import { withUses } from "@/db/material-edits";
import { findUserTerm } from "@/db/materials";
import { termContents } from "@/db/term-edits";
import { countMaterialsByCourse, listTermCourses, listTermWideMaterials } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { localIsoDate } from "@/domain/current-term";
import { formatPeriod } from "@/lib/format";

export default async function TermPage({ params }: PageProps<"/terms/[termId]">) {
  const { termId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const term = findUserTerm(db, user.id, termId);
  if (!term) notFound();
  const courses = listTermCourses(db, term.id);
  const counts = countMaterialsByCourse(db, term.id);
  const termWide = withReadings(db, withUses(db, listTermWideMaterials(db, term.id)));
  const newCourseHref = `/terms/${term.id}/courses/new`;

  return (
    <>
      <PageHeader
        title={`Semestre ${term.name}`}
        description={formatPeriod(term.startDate, term.endDate)}
        actions={
          <>
            <TermEditor
              term={{ id: term.id, name: term.name, startDate: term.startDate, endDate: term.endDate }}
              contents={termContents(db, term.id)}
              today={localIsoDate()}
            />
            <UploadDialog termId={term.id} courses={courses} aiConfigured={aiConfigured()} />
          </>
        }
      />
      <PageBody>
        <TermProgressCard startDate={term.startDate} endDate={term.endDate} today={localIsoDate()} />

        <section id="disciplinas" className="grid scroll-mt-6 gap-4">
          <SectionTitle count={courses.length} icon={<BookOpen />}>
            Disciplinas
          </SectionTitle>
          {courses.length === 0 ? (
            <EmptyState
              title="Nenhuma disciplina neste semestre ainda"
              description="Cadastre as disciplinas para separar os arquivos de cada uma."
              action={{ href: newCourseHref, label: "Cadastrar disciplina" }}
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {courses.map((course, position) => (
                <CourseCard
                  key={course.id}
                  href={`/terms/${term.id}/courses/${course.id}`}
                  name={course.name}
                  professor={course.professor}
                  position={position}
                  materialCount={counts.get(course.id) ?? 0}
                />
              ))}
              <NewCourseCard href={newCourseHref} />
            </div>
          )}
        </section>

        <section className="grid gap-4">
          <SectionTitle
            count={termWide.length}
            icon={<FolderOpen />}
            description="Horário, calendário acadêmico e outros arquivos que não são de uma disciplina."
          >
            Arquivos do semestre
          </SectionTitle>
          <MaterialList
            termId={term.id}
            materials={termWide}
            courses={courses}
            aiConfigured={aiConfigured()}
            empty="Nenhum arquivo do semestre ainda"
            emptyHint='O print do horário entra aqui. Use "Enviar arquivo" e escolha "Arquivo do semestre".'
            compactEmpty={courses.length === 0}
          />
        </section>
      </PageBody>
    </>
  );
}

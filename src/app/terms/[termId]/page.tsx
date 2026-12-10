import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { renameTermAction } from "@/actions/terms";
import { CourseDot } from "@/components/courses/course-dot";
import { RenameDialog } from "@/components/forms/rename-dialog";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Toni } from "@/components/brand/toni";
import { UploadDialog } from "@/components/materials/upload-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { findUserTerm } from "@/db/materials";
import { countMaterialsByCourse, listTermCourses, listTermWideMaterials } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { formatPeriod, pluralize } from "@/lib/format";

export default async function TermPage({ params }: PageProps<"/terms/[termId]">) {
  const { termId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const term = findUserTerm(db, user.id, termId);
  if (!term) notFound();
  const courses = listTermCourses(db, term.id);
  const counts = countMaterialsByCourse(db, term.id);
  const termWide = listTermWideMaterials(db, term.id);

  return (
    <>
      <PageHeader
        title={`Semestre ${term.name}`}
        description={formatPeriod(term.startDate, term.endDate)}
        actions={
          <>
            <RenameDialog
              action={renameTermAction.bind(null, term.id)}
              currentName={term.name}
              what="semestre"
            />
            <UploadDialog termId={term.id} courses={courses} />
          </>
        }
      />
      <PageBody>
        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">Disciplinas</h2>
          {courses.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
                <Toni size={140} />
                <p className="font-medium">Nenhuma disciplina neste semestre ainda.</p>
                <Link
                  href={`/terms/${term.id}/courses/new`}
                  className={buttonVariants({ variant: "outline", className: "mt-2" })}
                >
                  <Plus />
                  Cadastrar disciplina
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {courses.map((course, position) => (
                <Link
                  key={course.id}
                  href={`/terms/${term.id}/courses/${course.id}`}
                  className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <Card className="h-full transition-colors hover:bg-muted/50">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <CourseDot position={position} />
                        {course.name}
                      </CardTitle>
                      <CardDescription>
                        {course.professor ?? "Professor não informado"} ·{" "}
                        {pluralize(counts.get(course.id) ?? 0, "arquivo", "arquivos")}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="grid gap-3">
          <div>
            <h2 className="text-lg font-semibold">Arquivos do semestre</h2>
            <p className="text-sm text-muted-foreground">
              Horário, calendário acadêmico e outros arquivos que não são de uma disciplina.
            </p>
          </div>
          <MaterialList materials={termWide} empty="Nenhum arquivo do semestre ainda." />
        </section>
      </PageBody>
    </>
  );
}

import { notFound } from "next/navigation";
import { createCourseAction } from "@/actions/courses";
import { CourseForm } from "@/components/courses/course-form";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { BookPlus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDb } from "@/db";
import { findUserTerm } from "@/db/materials";
import { getCurrentUser } from "@/db/users";

export default async function NewCoursePage({ params }: PageProps<"/terms/[termId]/courses/new">) {
  const { termId } = await params;
  const user = await getCurrentUser();
  const term = findUserTerm(await getDb(), user.id, termId);
  if (!term) notFound();

  return (
    <>
      <PageHeader title="Nova disciplina" description={`Semestre ${term.name}`} />
      <PageBody>
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-[10px] bg-muted text-muted-foreground">
                  <BookPlus className="size-5" aria-hidden />
                </span>
                Dados da disciplina
              </CardTitle>
            <CardDescription>O nome não pode se repetir dentro do semestre.</CardDescription>
          </CardHeader>
          <CardContent>
            <CourseForm action={createCourseAction.bind(null, term.id)} />
          </CardContent>
        </Card>
      </PageBody>
    </>
  );
}

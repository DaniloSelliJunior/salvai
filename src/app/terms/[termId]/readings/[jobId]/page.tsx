import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isUuid } from "@/actions/form-state";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ScheduleReview } from "@/components/readings/schedule-review";
import { SyllabusReview } from "@/components/readings/syllabus-review";
import type { ReviewFile } from "@/components/readings/review-parts";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { findUserReading } from "@/db/ai-jobs";
import { listCourseAssessments, listTermSlots } from "@/db/calendar";
import { listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import type { ReadingStatus } from "@/domain/ai-reading";
import { nameKey } from "@/domain/name-key";
import { initialCourseLinks, readingDraft, scheduleReviewItems, syllabusReviewItems } from "@/domain/reading-review";
import { formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils";

// Why a reading that is not "Para revisar" cannot be reviewed, in plain words.
const NOT_REVIEWABLE: Record<Exclude<ReadingStatus, "awaiting_review">, string> = {
  pending: "Esta leitura ainda está na fila. Quando a IA terminar, ela aparece aqui para revisar.",
  running: "A IA ainda está lendo este arquivo. Quando terminar, ele aparece aqui para revisar.",
  failed: "A leitura deste arquivo falhou. Você pode cadastrar à mão.",
  completed: "Esta leitura já foi confirmada.",
  discarded: "Esta leitura foi descartada. O arquivo continua na lista.",
};

// Review of an AI reading (AGENTS.md, section 7.3 and stage 2, step 10):
// the file on the left, what the AI read on the right. Nothing is saved
// until "Confirmar".
export default async function ReadingReviewPage({ params }: PageProps<"/terms/[termId]/readings/[jobId]">) {
  const { termId, jobId } = await params;
  if (!isUuid(jobId)) notFound();
  const user = await getCurrentUser();
  const db = await getDb();
  const reading = findUserReading(db, user.id, jobId);
  if (!reading || reading.term.id !== termId) notFound();
  const { job, material, term } = reading;

  const courses = listTermCourses(db, term.id).map((course) => ({ id: course.id, name: course.name }));
  const backHref = material.courseId ? `/terms/${term.id}/courses/${material.courseId}` : `/terms/${term.id}`;
  const period = { startDate: term.startDate, endDate: term.endDate };
  const file: ReviewFile = { id: material.id, name: material.originalName, isPdf: material.mimeType === "application/pdf" };
  const draft = job.status === "awaiting_review" ? readingDraft(job.flow, job.draft) : null;

  const syllabusCourse =
    draft?.flow === "syllabus" ? courses.find((course) => course.id === draft.courseId) : undefined;
  const kind = job.flow === "syllabus" ? `Plano de ensino${syllabusCourse ? ` · ${syllabusCourse.name}` : ""}` : "Horário";
  const description = (
    <>
      {kind} · {term.name} ({formatPeriod(term.startDate, term.endDate)})
    </>
  );

  if (!draft) {
    const message =
      job.status === "awaiting_review"
        ? "Não foi possível abrir esta leitura. Descarte-a na lista de arquivos e peça a leitura de novo."
        : NOT_REVIEWABLE[job.status];
    return (
      <>
        <PageHeader title="Revisar leitura" description={description} />
        <PageBody>
          <div className="grid justify-items-start gap-4 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-6">
            <p className="text-[15px]">{message}</p>
            <Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
              <ArrowLeft />
              Voltar para os arquivos
            </Link>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Revisar leitura" description={description} />
      <PageBody>
        {draft.flow === "syllabus" ? (
          <SyllabusReview
            jobId={job.id}
            file={file}
            term={period}
            courses={courses}
            takenNames={Object.fromEntries(
              courses.map((course) => [
                course.id,
                listCourseAssessments(db, course.id).map((assessment) => nameKey(assessment.name)),
              ]),
            )}
            initialCourseId={draft.courseId}
            courseFlags={draft.courseFlags}
            initialItems={syllabusReviewItems(draft)}
          />
        ) : (
          <ScheduleReview
            jobId={job.id}
            file={file}
            term={period}
            courses={courses}
            existingSlots={listTermSlots(db, term.id)}
            newCourses={draft.newCourses}
            initialItems={scheduleReviewItems(draft)}
            initialLinks={initialCourseLinks(draft)}
          />
        )}
      </PageBody>
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { isUuid } from "@/actions/form-state";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { Toni } from "@/components/brand/toni";
import { ReadingFailedCard, ReadingWaitCard } from "@/components/readings/reading-status-card";
import { ScheduleReview } from "@/components/readings/schedule-review";
import { SyllabusReview } from "@/components/readings/syllabus-review";
import type { ReviewFile } from "@/components/readings/review-parts";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { findUserReading } from "@/db/ai-jobs";
import { listCourseAssessments, listTermSlots } from "@/db/calendar";
import { listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { readingScreen, readingWait } from "@/domain/ai-reading";
import { failureMessage } from "@/domain/ai-retry";
import { isUsableRule } from "@/domain/grading/rule";
import {
  initialCourseLinks,
  readingDraft,
  scheduleReviewItems,
  syllabusReviewItems,
  withoutMissingCourses,
  workloadReviewState,
} from "@/domain/reading-review";
import { courseDataState } from "@/domain/reading-course";
import { planRuleOf } from "@/domain/reading-rule";
import { formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils";

// The time of this request: the page is rendered on the server for each
// request (it reads the database), so the countdown is as of now.
const requestTime = () => Date.now();

// A reading that is over, in plain words (the others have their own card).
const CLOSED: Record<"completed" | "discarded", string> = {
  completed: "Esta leitura já foi confirmada.",
  discarded: "Esta leitura foi descartada. O arquivo continua na lista.",
};

// Review of an AI reading (docs/especificacao.md, sections 7.3 and 7.3.3):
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

  const courses = listTermCourses(db, term.id).map((course) => ({
    id: course.id,
    name: course.name,
    professor: course.professor,
    workloadHours: course.workloadHours,
    minimumAttendance: course.minimumAttendance,
    hasSavedRule: isUsableRule(course.gradingRule),
    hasRule: course.gradingRule !== null,
  }));
  const backHref = material.courseId ? `/terms/${term.id}/courses/${material.courseId}` : `/terms/${term.id}`;
  const period = { startDate: term.startDate, endDate: term.endDate };
  const file: ReviewFile = { id: material.id, name: material.originalName, isPdf: material.mimeType === "application/pdf" };
  const saved = job.status === "awaiting_review" ? readingDraft(job.flow, job.draft) : null;
  const draft = saved && withoutMissingCourses(saved, new Set(courses.map((course) => course.id)));

  const syllabusCourse =
    draft?.flow === "syllabus" ? courses.find((course) => course.id === draft.courseId) : undefined;
  const kind = job.flow === "syllabus" ? `Plano de ensino${syllabusCourse ? ` · ${syllabusCourse.name}` : ""}` : "Horário";
  const description = (
    <>
      {kind} · {term.name} ({formatPeriod(term.startDate, term.endDate)})
    </>
  );

  // In the queue or reading: the waiting card, refreshed until the review
  // (or a failure) takes its place, without the student clicking anything.
  const screen = readingScreen(job.status, draft !== null);
  if (screen === "wait") {
    const back = material.courseId
      ? { href: backHref, label: "Voltar para a disciplina" }
      : { href: backHref, label: "Voltar para o semestre" };
    return (
      <>
        <PageHeader title="Revisar leitura" description={description} />
        <PageBody>
          <ReadingWaitCard jobId={job.id} fileName={material.originalName} wait={readingWait(job, requestTime())} back={back} />
        </PageBody>
      </>
    );
  }

  if (screen === "failed") {
    return (
      <>
        <PageHeader title="Revisar leitura" description={description} />
        <PageBody>
          <ReadingFailedCard
            jobId={job.id}
            termId={term.id}
            courseId={material.courseId}
            flow={job.flow}
            fileName={material.originalName}
            message={job.error ?? failureMessage(job.errorKind ?? "permanent")}
          />
        </PageBody>
      </>
    );
  }

  if (!draft) {
    const message =
      job.status === "completed" || job.status === "discarded"
        ? CLOSED[job.status]
        : "Não foi possível abrir esta leitura. Descarte-a na lista de arquivos e peça a leitura de novo.";
    return (
      <>
        <PageHeader title="Revisar leitura" description={description} />
        <PageBody>
          <div className="flex flex-col gap-4 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-6 sm:flex-row sm:items-center">
            {job.status === "completed" && <Toni pose="positivo" size={120} phoneSize={100} className="self-center" />}
            <div className="grid justify-items-start gap-4">
              <p className="text-[15px]">{message}</p>
              <Link href={backHref} className={cn(buttonVariants({ variant: "outline" }))}>
                <ArrowLeft />
                Voltar para os arquivos
              </Link>
            </div>
          </div>
        </PageBody>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Revisar leitura"
        description={description}
        before={<Toni pose="ideia" size={130} phoneSize={72} />}
      />
      <PageBody>
        {draft.flow === "syllabus" ? (
          <SyllabusReview
            jobId={job.id}
            file={file}
            term={period}
            courses={courses}
            existing={Object.fromEntries(courses.map((course) => [course.id, listCourseAssessments(db, course.id)]))}
            initialCourseId={draft.courseId}
            courseFlags={draft.courseFlags}
            initialItems={syllabusReviewItems(draft)}
            initialWorkload={workloadReviewState(draft)}
            initialCourseData={courseDataState(draft)}
            planRule={planRuleOf(draft)}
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

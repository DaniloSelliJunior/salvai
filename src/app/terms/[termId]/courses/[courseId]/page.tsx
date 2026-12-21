import { notFound } from "next/navigation";
import { ClipboardCheck, Clock, Files } from "lucide-react";
import { createAssessmentAction, createSlotAction } from "@/actions/calendar";
import { AssessmentDialog } from "@/components/calendar/assessment-dialog";
import { AssessmentList, weightSummary } from "@/components/calendar/assessment-list";
import { SlotDialog } from "@/components/calendar/slot-dialog";
import { SlotList } from "@/components/calendar/slot-list";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, SectionTitle } from "@/components/layout/page-header";
import { ConfirmedNotice, confirmedMessage } from "@/components/readings/confirmed-notice";
import { getDb } from "@/db";
import { listCourseAssessments, listCourseSlots, listTermHolidays } from "@/db/calendar";
import { withReadings } from "@/db/ai-jobs";
import { findUserTerm } from "@/db/materials";
import { findUserCourse, listCourseMaterials } from "@/db/terms";
import { getCurrentUser } from "@/db/users";

export default async function CoursePage({ params, searchParams }: PageProps<"/terms/[termId]/courses/[courseId]">) {
  const { termId, courseId } = await params;
  const query = await searchParams;
  const user = await getCurrentUser();
  const db = await getDb();
  const course = findUserCourse(db, user.id, courseId);
  const term = findUserTerm(db, user.id, termId);
  if (!course || !term || course.termId !== term.id) notFound();
  const period = { startDate: term.startDate, endDate: term.endDate };
  const materials = withReadings(db, listCourseMaterials(db, course.id));
  const slots = listCourseSlots(db, course.id);
  const holidays = listTermHolidays(db, term.id).map((holiday) => holiday.date);
  const assessments = listCourseAssessments(db, course.id);

  return (
    <PageBody>
      <ConfirmedNotice query={query} />
      <section id="horario" className="grid scroll-mt-6 gap-4">
        <SectionTitle
          count={slots.length}
          icon={<Clock />}
          description="Aulas da semana. As do semestre são geradas a partir delas."
          action={<SlotDialog action={createSlotAction.bind(null, course.id)} term={period} />}
        >
          Horário
        </SectionTitle>
        <SlotList courseId={course.id} slots={slots} term={period} holidays={holidays} />
      </section>

      <section id="avaliacoes" className="grid scroll-mt-6 gap-4">
        <SectionTitle
          count={assessments.length}
          icon={<ClipboardCheck />}
          description={weightSummary(assessments) ?? "Provas e trabalhos, com data e peso quando o plano disser."}
          action={<AssessmentDialog action={createAssessmentAction.bind(null, course.id)} term={period} />}
        >
          Avaliações
        </SectionTitle>
        <AssessmentList courseId={course.id} assessments={assessments} term={period} />
      </section>

      <section className="grid gap-4">
        <SectionTitle count={materials.length} icon={<Files />}>
          Materiais
        </SectionTitle>
        <MaterialList
          termId={termId}
          materials={materials}
          empty="Nenhum material nesta disciplina ainda"
          emptyHint='Slides, listas e fotos do quadro entram aqui. Use "Enviar arquivo".'
          compactEmpty={confirmedMessage(query) !== null}
        />
      </section>
    </PageBody>
  );
}

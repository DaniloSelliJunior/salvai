import { notFound } from "next/navigation";
import { ClipboardCheck, Clock, Files } from "lucide-react";
import { createAssessmentAction, createSlotAction } from "@/actions/calendar";
import { AssessmentDialog } from "@/components/calendar/assessment-dialog";
import { AssessmentList, weightSummary } from "@/components/calendar/assessment-list";
import { SlotDialog } from "@/components/calendar/slot-dialog";
import { SlotList } from "@/components/calendar/slot-list";
import { NextAssessments } from "@/components/courses/next-assessments";
import { AttendanceOverview, AverageCard } from "@/components/courses/overview-cards";
import { TodayLessons } from "@/components/courses/today-lessons";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, SectionTitle } from "@/components/layout/page-header";
import { ConfirmedNotice, confirmedMessage } from "@/components/readings/confirmed-notice";
import { getDb } from "@/db";
import { listCourseAssessments, listCourseSlots, listTermHolidays } from "@/db/calendar";
import { withReadings } from "@/db/ai-jobs";
import { findCourseGrades } from "@/db/grades";
import { findUserTerm } from "@/db/materials";
import { listCourseMaterials, listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { courseAttendance } from "@/domain/attendance-view";
import { localIsoDate } from "@/domain/current-term";
import { buildGradesView, nextAssessments } from "@/domain/grading/grades-view";

// "Visão geral" of a course: today first, then a summary of the other tabs,
// the schedule and the files (AGENTS.md, section 7.4).
export default async function CoursePage({ params, searchParams }: PageProps<"/terms/[termId]/courses/[courseId]">) {
  const { termId, courseId } = await params;
  const query = await searchParams;
  const user = await getCurrentUser();
  const db = await getDb();
  const found = findCourseGrades(db, user.id, courseId);
  const term = findUserTerm(db, user.id, termId);
  if (!found || !term || found.course.termId !== term.id) notFound();
  const { course } = found;
  const courseHref = `/terms/${term.id}/courses/${course.id}`;
  const today = localIsoDate();
  const attendance = courseAttendance(found, today);
  const grades = buildGradesView(found.rule, found.assessments, found.isDefaultRule, attendance.input);
  const position = listTermCourses(db, term.id).findIndex((other) => other.id === course.id);
  const period = { startDate: term.startDate, endDate: term.endDate };
  const materials = withReadings(db, listCourseMaterials(db, course.id));
  const slots = listCourseSlots(db, course.id);
  const holidays = listTermHolidays(db, term.id).map((holiday) => holiday.date);
  const assessments = listCourseAssessments(db, course.id);

  return (
    <PageBody>
      <ConfirmedNotice query={query} />
      <TodayLessons view={attendance.today} attendanceHref={`${courseHref}/attendance`} />
      <div className="grid gap-5 md:grid-cols-2">
        <AverageCard
          summary={grades.summary}
          hasAssessments={found.assessments.length > 0}
          href={`${courseHref}/grades`}
        />
        <AttendanceOverview view={attendance.view} href={`${courseHref}/attendance`} />
      </div>
      <NextAssessments
        assessments={nextAssessments(found.assessments, today)}
        course={{ name: course.name, position }}
        gradesHref={`${courseHref}/grades`}
      />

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

      <section id="materiais" className="grid scroll-mt-6 gap-4">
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

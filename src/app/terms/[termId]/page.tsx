import { notFound } from "next/navigation";
import { BookOpen, CalendarOff, FolderOpen } from "lucide-react";
import { addNationalHolidaysAction, createHolidayAction } from "@/actions/calendar";
import { renameTermAction } from "@/actions/terms";
import { HolidayDialog } from "@/components/calendar/holiday-dialog";
import { HolidayList } from "@/components/calendar/holiday-list";
import { NationalHolidaysDialog } from "@/components/calendar/national-holidays-dialog";
import { CourseCard, NewCourseCard } from "@/components/courses/course-card";
import { RenameDialog } from "@/components/forms/rename-dialog";
import { EmptyState } from "@/components/layout/empty-state";
import { MaterialList } from "@/components/materials/material-list";
import { PageBody, PageHeader, SectionTitle } from "@/components/layout/page-header";
import { UploadDialog } from "@/components/materials/upload-dialog";
import { TermProgressCard } from "@/components/terms/term-progress-card";
import { getDb } from "@/db";
import { listTermHolidays } from "@/db/calendar";
import { findUserTerm } from "@/db/materials";
import { countMaterialsByCourse, listTermCourses, listTermWideMaterials } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { brazilianHolidaysBetween } from "@/domain/br-holidays";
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
  const termWide = listTermWideMaterials(db, term.id);
  const holidays = listTermHolidays(db, term.id);
  const period = { startDate: term.startDate, endDate: term.endDate };
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const national = brazilianHolidaysBetween(term.startDate, term.endDate).map((holiday) => ({
    ...holiday,
    exists: holidayDates.has(holiday.date),
  }));
  const newCourseHref = `/terms/${term.id}/courses/new`;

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
        <TermProgressCard startDate={term.startDate} endDate={term.endDate} today={localIsoDate()} />

        <section className="grid gap-4">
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
            count={holidays.length}
            icon={<CalendarOff />}
            description="Dias sem aula em todas as disciplinas."
            action={
              <div className="flex flex-wrap gap-3">
                {national.length > 0 && (
                  <NationalHolidaysDialog action={addNationalHolidaysAction.bind(null, term.id)} holidays={national} />
                )}
                <HolidayDialog action={createHolidayAction.bind(null, term.id)} term={period} />
              </div>
            }
          >
            Feriados
          </SectionTitle>
          <HolidayList termId={term.id} holidays={holidays} term={period} />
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
            materials={termWide}
            empty="Nenhum arquivo do semestre ainda"
            emptyHint='O print do horário entra aqui. Use "Enviar arquivo" e escolha "Arquivo do semestre".'
          />
        </section>
      </PageBody>
    </>
  );
}

import { notFound } from "next/navigation";
import { CalendarCheck, CalendarOff } from "lucide-react";
import { addNationalHolidaysAction, createHolidayAction } from "@/actions/calendar";
import { HolidayDialog } from "@/components/calendar/holiday-dialog";
import { HolidayList } from "@/components/calendar/holiday-list";
import { NationalHolidaysDialog } from "@/components/calendar/national-holidays-dialog";
import { ScrollToCurrentWeek } from "@/components/calendar/scroll-to-current-week";
import { CURRENT_WEEK_ID, type CourseInfo, WeekList } from "@/components/calendar/week-list";
import { EmptyState } from "@/components/layout/empty-state";
import { PageBody, PageHeader, SectionTitle } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/db";
import { listTermAgenda, listTermHolidays } from "@/db/calendar";
import { findUserTerm } from "@/db/materials";
import { listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { brazilianHolidaysBetween } from "@/domain/br-holidays";
import { localIsoDate } from "@/domain/current-term";
import { groupByWeek } from "@/domain/week-agenda";
import { formatPeriod } from "@/lib/format";
import { cn } from "@/lib/utils";

// Lessons, exams, assignments and holidays of the term, week by week. The
// month and week grid of section 7.5 comes later (FullCalendar).
export default async function CalendarPage({ params }: PageProps<"/terms/[termId]/calendar">) {
  const { termId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const term = findUserTerm(db, user.id, termId);
  if (!term) notFound();

  const today = localIsoDate();
  const entries = listTermAgenda(db, term.id);
  const weeks = groupByWeek(term, entries, today);
  const courses = new Map<string, CourseInfo>(
    listTermCourses(db, term.id).map((course, position) => [course.id, { name: course.name, position }]),
  );
  const hasCurrentWeek = weeks.some((week) => week.isCurrent);
  const holidays = listTermHolidays(db, term.id);
  const period = { startDate: term.startDate, endDate: term.endDate };
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const national = brazilianHolidaysBetween(term.startDate, term.endDate).map((holiday) => ({
    ...holiday,
    exists: holidayDates.has(holiday.date),
  }));

  return (
    <>
      <PageHeader
        title="Calendário"
        description={`Semestre ${term.name} · ${formatPeriod(term.startDate, term.endDate)}`}
        actions={
          hasCurrentWeek && entries.length > 0 ? (
            <a href={`#${CURRENT_WEEK_ID}`} className={cn(buttonVariants({ variant: "outline" }))}>
              <CalendarCheck />
              Ir para esta semana
            </a>
          ) : undefined
        }
      />
      <PageBody>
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

        {entries.length === 0 ? (
          <EmptyState
            title="Nada no calendário ainda"
            description="Cadastre o horário em cada disciplina. As aulas aparecem aqui sozinhas, semana a semana, pulando os feriados."
            action={{ href: `/terms/${term.id}`, label: "Abrir o semestre" }}
          />
        ) : (
          <>
            <WeekList weeks={weeks} courses={courses} today={today} />
            {hasCurrentWeek && <ScrollToCurrentWeek targetId={CURRENT_WEEK_ID} />}
          </>
        )}
      </PageBody>
    </>
  );
}

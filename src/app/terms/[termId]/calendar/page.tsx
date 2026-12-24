import { notFound } from "next/navigation";
import { CalendarLegend } from "@/components/calendar/calendar-legend";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";
import { HolidayBox } from "@/components/calendar/holiday-box";
import { MonthGrid } from "@/components/calendar/month-grid";
import { type CourseInfo, WeekCard } from "@/components/calendar/week-list";
import { WeekTable } from "@/components/calendar/week-table";
import { EmptyState } from "@/components/layout/empty-state";
import { PageBody, PageHeader } from "@/components/layout/page-header";
import { ConfirmedNotice } from "@/components/readings/confirmed-notice";
import { getDb } from "@/db";
import { listTermAgenda, listTermHolidays, listTermSlots } from "@/db/calendar";
import { findUserTerm } from "@/db/materials";
import { listTermCourses } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { brazilianHolidaysBetween } from "@/domain/br-holidays";
import { buildMonthView, buildWeekView, ghostLessons, readCalendarQuery } from "@/domain/calendar-views";
import { localIsoDate } from "@/domain/current-term";
import { groupByWeek } from "@/domain/week-agenda";
import { formatPeriod } from "@/lib/format";

// The term calendar (docs/especificacao.md, section 7.5): holidays on top, then a week as
// a table or a month as a grid. The view and the date come from the URL.
export default async function CalendarPage({ params, searchParams }: PageProps<"/terms/[termId]/calendar">) {
  const { termId } = await params;
  const user = await getCurrentUser();
  const db = await getDb();
  const term = findUserTerm(db, user.id, termId);
  if (!term) notFound();

  // Today from the computer clock, as a plain date (no Date with a time zone).
  const today = localIsoDate();
  const period = { startDate: term.startDate, endDate: term.endDate };
  const query = await searchParams;
  const { view, date } = readCalendarQuery(query, period, today);

  const entries = listTermAgenda(db, term.id);
  const slots = listTermSlots(db, term.id);
  const holidays = listTermHolidays(db, term.id);
  const ghosts = ghostLessons(
    period,
    slots,
    holidays.map((holiday) => holiday.date),
  );
  const courseList = listTermCourses(db, term.id).map((course, position) => ({ id: course.id, name: course.name, position }));
  const courses = new Map<string, CourseInfo>(courseList.map((course) => [course.id, course]));

  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const national = brazilianHolidaysBetween(term.startDate, term.endDate).map((holiday) => ({
    ...holiday,
    exists: holidayDates.has(holiday.date),
  }));

  const input = { term: period, entries, ghosts, slots, today, date };
  const week = view === "week" ? buildWeekView(input) : null;
  const month = view === "month" ? buildMonthView(input) : null;
  // On a phone the week is the list of days (the table does not fit).
  const phoneWeek = week
    ? (groupByWeek(period, entries, today).find((w) => w.start === week.start) ?? {
        start: week.start,
        end: week.end,
        isCurrent: week.isCurrent,
        days: [],
      })
    : null;

  return (
    <>
      <PageHeader title="Calendário" description={`Semestre ${term.name} · ${formatPeriod(term.startDate, term.endDate)}`} />
      <PageBody>
        <ConfirmedNotice query={query} />
        <HolidayBox termId={term.id} holidays={holidays} national={national} term={period} />

        <section aria-label="Calendário do semestre" className="grid gap-4">
          <CalendarToolbar
            termId={term.id}
            view={view}
            date={date}
            today={today}
            label={week?.label ?? month!.label}
            isCurrent={week?.isCurrent ?? false}
            previous={week?.previous ?? month!.previous}
            next={week?.next ?? month!.next}
          />
          {week && phoneWeek && (
            <>
              <div className="hidden md:block">
                <WeekTable week={week} courses={courses} />
              </div>
              <div className="md:hidden">
                <WeekCard week={phoneWeek} courses={courses} today={today} />
              </div>
            </>
          )}
          {month && <MonthGrid month={month} courses={courses} termId={term.id} />}
          {slots.length === 0 && (
            <EmptyState
              compact
              title="Nenhum horário cadastrado"
              description="Cadastre o horário em cada disciplina. As aulas aparecem aqui sozinhas, pulando os feriados."
              action={{ href: `/terms/${term.id}`, label: "Abrir o semestre" }}
            />
          )}
          <CalendarLegend courses={courseList} />
        </section>
      </PageBody>
    </>
  );
}

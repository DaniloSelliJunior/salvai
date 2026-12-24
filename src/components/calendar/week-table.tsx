import { CalendarOff, Flag, MapPin } from "lucide-react";
import { type CalendarEvent, EVENT_KIND, eventLabel } from "@/components/calendar/event-tag";
import { CourseBadge, courseTag, courseTone } from "@/components/courses/course-badge";
import type { CourseInfo } from "@/components/calendar/week-list";
import type { CalendarDay, WeekView } from "@/domain/calendar-views";
import { weekdayName } from "@/domain/slot-conflict";
import type { AgendaEntry } from "@/domain/week-agenda";
import { formatDayMonth, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

type Lesson = Extract<AgendaEntry, { type: "lesson" }>;

// The week as a table (docs/especificacao.md, section 7.5): days in columns, the class
// times of the term in rows. A holiday column is "sem aula", with the lessons
// it took away crossed out. Days outside the term have a
// plain header in the faded text color, never opacity: it must stay readable.
export function WeekTable({ week, courses }: { week: WeekView; courses: Map<string, CourseInfo> }) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-1.5">
      <caption className="sr-only">Semana de {week.label}</caption>
      <colgroup>
        <col className="w-16" />
        {week.days.map((day) => (
          <col key={day.date} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <td />
          {week.days.map((day) => (
            <th key={day.date} scope="col" className="p-0 text-left align-top font-normal">
              <DayHeader day={day} />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {week.events && (
          <tr>
            <th scope="row" className="pt-2 text-left align-top text-xs font-normal text-muted-foreground">
              Provas e trabalhos
            </th>
            {week.events.map((cell) => (
              <td key={cell.date} className="p-0 align-top">
                <div className="grid grid-cols-1 gap-1">
                  {cell.events.map((event) => (
                    <EventCard key={event.id} event={event} course={event.courseId ? courses.get(event.courseId) : undefined} />
                  ))}
                </div>
              </td>
            ))}
          </tr>
        )}
        {week.rows.map((row) => (
          <tr key={`${row.startTime}-${row.endTime}`}>
            <th scope="row" className="pt-2 text-left align-top text-xs leading-tight font-normal text-muted-foreground tabular-nums">
              {row.startTime}
              <br />
              {row.endTime}
            </th>
            {row.cells.map((cell, i) => {
              const day = week.days[i];
              return (
                <td
                  key={cell.date}
                  className={cn("h-16 rounded-[12px] p-0 align-top", day.holiday && "bg-no-class-cell")}
                >
                  <div className="grid grid-cols-1 gap-1">
                    {cell.lessons.map((lesson) => (
                      <LessonBlock key={lesson.id} lesson={lesson} course={courses.get(lesson.courseId)} />
                    ))}
                    {cell.ghosts.map((ghost) => (
                      <GhostBlock key={ghost.slotId} course={courses.get(ghost.courseId)} />
                    ))}
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function DayHeader({ day }: { day: CalendarDay }) {
  return (
    <div
      className={cn(
        "rounded-[12px] border-2 px-2 py-1.5",
        day.holiday
          ? "border-dashed border-no-class-dash bg-no-class-cell text-no-class-text"
          : day.isToday
            ? "border-link border-b-4 bg-muted"
            : day.inTerm
              ? "border-border bg-muted"
              : "border-border text-faded",
      )}
    >
      <p className={cn("flex justify-between text-xs capitalize", day.isToday ? "text-link" : !day.holiday && day.inTerm && "text-muted-foreground")}>
        <span>{weekdayName(day.weekday).slice(0, 3)}</span>
        {day.isToday && <span className="font-bold normal-case">hoje</span>}
      </p>
      <p className={cn("font-display text-base tabular-nums", day.inTerm ? "font-extrabold" : "font-medium")}>{formatDayMonth(day.date)}</p>
      {day.holiday && (
        <p className="mt-0.5 flex items-start gap-1 text-xs leading-tight">
          <CalendarOff className="mt-px size-3.5 shrink-0 text-no-class-icon" aria-hidden />
          <span>
            <span className="sr-only">Feriado: </span>
            {day.holiday.title}
          </span>
        </p>
      )}
    </div>
  );
}

function LessonBlock({ lesson, course }: { lesson: Lesson; course?: CourseInfo }) {
  return (
    <div className={cn("rounded-[12px] border-2 border-b-4 p-1.5", course ? courseTone(course.position) : "border-border")}>
      <p className="flex min-w-0 items-start gap-1.5 text-sm leading-tight font-semibold">
        {course && <CourseBadge name={course.name} position={course.position} size="xs" />}
        <span className="line-clamp-2 break-words" title={course?.name}>
          {course?.name ?? "Aula"}
        </span>
      </p>
      {lesson.location && (
        <p className="mt-0.5 flex items-center gap-1 truncate text-xs">
          <MapPin className="size-3 shrink-0" aria-hidden />
          {lesson.location}
        </p>
      )}
    </div>
  );
}

// A lesson the holiday took away: crossed out, dashed, "sem aula".
function GhostBlock({ course }: { course?: CourseInfo }) {
  return (
    <div className="rounded-[12px] border-2 border-dashed border-no-class-dash bg-no-class-cell p-1.5 text-no-class-text">
      <p className="flex min-w-0 items-start gap-1.5 text-sm leading-tight">
        {course && <CourseBadge name={course.name} position={course.position} size="xs" />}
        <span className="line-clamp-2 break-words line-through" title={course?.name}>
          {course?.name ?? "Aula"}
        </span>
      </p>
      <p className="mt-0.5 text-xs">sem aula</p>
    </div>
  );
}

// Same pattern as the month's EventTag, with room for the full course name.
function EventCard({ event, course }: { event: CalendarEvent; course?: CourseInfo }) {
  return (
    <div
      className={cn(
        "relative rounded-[12px] border-2 border-b-[3px] p-1.5 text-xs",
        course ? courseTag(course.position) : "border-border-strong bg-surface",
      )}
    >
      <span className="sr-only">{eventLabel(event, course?.name)}</span>
      <p aria-hidden className="flex items-center gap-1.5 text-sm leading-tight font-semibold">
        {course && <CourseBadge name={course.name} position={course.position} size="xs" />}
        <Flag className={cn("size-3.5 shrink-0", course && "hidden lg:block")} />
        <span className="min-w-0 break-words">{event.title}</span>
      </p>
      {course && (
        <p aria-hidden className="mt-0.5 line-clamp-2 break-words" title={course.name}>
          {course.name}
        </p>
      )}
      <p>
        <span aria-hidden>{EVENT_KIND[event.kind]}</span>
        {event.weight !== null && ` · peso ${formatPercent(event.weight)}`}
      </p>
    </div>
  );
}

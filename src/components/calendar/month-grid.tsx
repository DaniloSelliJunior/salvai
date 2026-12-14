import Link from "next/link";
import { CalendarOff, Flag } from "lucide-react";
import { CourseBadge, courseOutline } from "@/components/courses/course-badge";
import type { CourseInfo } from "@/components/calendar/week-list";
import type { MonthDay, MonthView } from "@/domain/calendar-views";
import { weekdayName } from "@/domain/slot-conflict";
import { calendarHref } from "@/lib/calendar-href";
import { formatIsoDateWithWeekday } from "@/lib/format";
import { cn } from "@/lib/utils";

const HEADERS = [1, 2, 3, 4, 5, 6, 7].map((weekday) => weekdayName(weekday).slice(0, 3));

// The month, Monday to Sunday (AGENTS.md, section 7.5). Each day opens its
// week. On a phone only the badges show: hours and names need the width.
export function MonthGrid({
  month,
  courses,
  termId,
}: {
  month: MonthView;
  courses: Map<string, CourseInfo>;
  termId: string;
}) {
  return (
    <section aria-label={month.label} className="grid gap-1 sm:gap-1.5">
      {/* Each day link says its full date, so the headers are only visual. */}
      <div aria-hidden className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {HEADERS.map((name) => (
          <div key={name} className="px-1 text-xs capitalize text-muted-foreground">
            {name}
          </div>
        ))}
      </div>
      {month.weeks.map((week) => (
        <ol key={week[0].date} className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {week.map((day) => (
            <li key={day.date} className="min-w-0">
              <DayCell day={day} courses={courses} termId={termId} />
            </li>
          ))}
        </ol>
      ))}
    </section>
  );
}

function DayCell({ day, courses, termId }: { day: MonthDay; courses: Map<string, CourseInfo>; termId: string }) {
  return (
    <Link
      href={calendarHref(termId, "week", day.date)}
      aria-label={`${formatIsoDateWithWeekday(day.date)}${day.holiday ? `, feriado: ${day.holiday.title}` : ""}: abrir a semana`}
      className={cn(
        "flex h-full min-h-16 flex-col gap-1 rounded-[12px] border-2 p-1 text-left sm:min-h-24 sm:p-1.5",
        day.holiday
          ? "border-dashed border-no-class-dash bg-no-class-cell text-no-class-text"
          : day.isToday
            ? "border-link border-b-4 bg-surface"
            : "border-border bg-surface hover:border-no-class-edge",
        !day.inMonth ? "opacity-30" : !day.inTerm && "opacity-50",
      )}
    >
      <span className={cn("flex items-baseline justify-between text-sm font-bold tabular-nums", day.isToday && "text-link")}>
        {Number(day.date.slice(8))}
        {day.isToday && <span className="hidden text-[10px] font-normal sm:inline">hoje</span>}
      </span>
      {day.holiday ? (
        <span className="flex items-start gap-1 text-[10px] leading-tight">
          <CalendarOff className="size-3 shrink-0 text-no-class-icon" aria-hidden />
          <span className="hidden sm:inline">{day.holiday.title}</span>
        </span>
      ) : (
        <span className="flex flex-wrap gap-0.5 sm:flex-col sm:gap-1">
          {day.lessons.map((lesson) => {
            const course = courses.get(lesson.courseId);
            return (
              <span key={lesson.id} className="flex items-center gap-1 text-[10px] tabular-nums">
                {course && <CourseBadge name={course.name} position={course.position} size="xs" />}
                <span className="hidden sm:inline">{lesson.startTime.slice(0, 2)}h</span>
              </span>
            );
          })}
        </span>
      )}
      {day.events.map((event) => {
        const course = event.courseId ? courses.get(event.courseId) : undefined;
        return (
          <span
            key={event.id}
            className={cn(
              "flex items-center gap-0.5 rounded-[8px] border-2 bg-surface px-1 text-[10px] font-semibold",
              course ? courseOutline(course.position) : "border-border-strong",
            )}
          >
            <Flag className="size-3 shrink-0" aria-hidden />
            <span className="hidden truncate sm:inline">{event.title}</span>
          </span>
        );
      })}
    </Link>
  );
}

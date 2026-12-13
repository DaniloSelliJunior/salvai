import { CalendarOff, CalendarDays, ClipboardList, MapPin, NotebookPen } from "lucide-react";
import { CourseBadge } from "@/components/courses/course-badge";
import { weekdayName } from "@/domain/slot-conflict";
import type { AgendaDay, AgendaEntry, AgendaWeek } from "@/domain/week-agenda";
import { formatDayMonth, formatPercent, pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

export type CourseInfo = { name: string; position: number };

export const CURRENT_WEEK_ID = "esta-semana";

const EVENT_LABEL = { exam: "Prova", assignment: "Trabalho", other: "Evento" } as const;
const EVENT_ICON = { exam: ClipboardList, assignment: NotebookPen, other: CalendarDays } as const;

// The term, week by week (stage 2, step 5). The current week is "where you
// are", so it gets the link blue (AGENTS.md, section 16), not a new color.
export function WeekList({
  weeks,
  courses,
  today,
}: {
  weeks: AgendaWeek[];
  courses: Map<string, CourseInfo>;
  today: string;
}) {
  return (
    <ol className="grid gap-6" aria-label="Semanas do semestre">
      {weeks.map((week) => (
        <WeekCard key={week.start} week={week} courses={courses} today={today} />
      ))}
    </ol>
  );
}

function summary(week: AgendaWeek): string {
  const all = week.days.flatMap((day) => day.entries);
  const count = (test: (e: AgendaEntry) => boolean) => all.filter(test).length;
  const parts = [
    [count((e) => e.type === "lesson"), "aula", "aulas"],
    [count((e) => e.type === "event" && e.kind === "exam"), "prova", "provas"],
    [count((e) => e.type === "event" && e.kind === "assignment"), "trabalho", "trabalhos"],
    [count((e) => e.type === "holiday"), "feriado", "feriados"],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, one, many]) => pluralize(n, one, many))
    .join(" · ");
}

function WeekCard({ week, courses, today }: { week: AgendaWeek; courses: Map<string, CourseInfo>; today: string }) {
  const titleId = `semana-${week.start}`;
  return (
    <li
      id={week.isCurrent ? CURRENT_WEEK_ID : undefined}
      aria-labelledby={titleId}
      className={cn(
        "scroll-mt-6 overflow-hidden rounded-[20px] border-2 border-b-[5px]",
        week.isCurrent ? "border-link-edge" : "border-border",
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b-2 px-5 py-3",
          week.isCurrent ? "border-link-edge bg-link-soft" : "border-border bg-muted",
        )}
      >
        <h2 id={titleId} className="flex items-center gap-2 text-base font-extrabold">
          {formatDayMonth(week.start)} a {formatDayMonth(week.end)}
          {week.isCurrent && <span className="font-sans text-sm font-bold text-link">· Esta semana</span>}
        </h2>
        <p className="text-sm text-muted-foreground tabular-nums">{summary(week) || "Nada nesta semana"}</p>
      </div>
      {week.days.length > 0 && (
        <ul>
          {week.days.map((day) => (
            <DayRow key={day.date} day={day} courses={courses} isToday={day.date === today} />
          ))}
        </ul>
      )}
    </li>
  );
}

function DayRow({ day, courses, isToday }: { day: AgendaDay; courses: Map<string, CourseInfo>; isToday: boolean }) {
  return (
    <li className="grid gap-2 border-b-2 border-border px-5 py-3 last:border-b-0 sm:grid-cols-[7rem_1fr] sm:gap-4">
      <p className="pt-2 font-display text-sm font-extrabold capitalize">
        {weekdayName(day.weekday).slice(0, 3)} {formatDayMonth(day.date)}
        {isToday && <span className="ml-1.5 font-sans text-xs font-bold normal-case text-link">hoje</span>}
      </p>
      <ul className="grid gap-2">
        {day.entries.map((entry) => (
          <li key={entry.id}>
            <Entry entry={entry} courses={courses} />
          </li>
        ))}
      </ul>
    </li>
  );
}

function Entry({ entry, courses }: { entry: AgendaEntry; courses: Map<string, CourseInfo> }) {
  if (entry.type === "holiday") {
    // Marked by shape, icon and words, not by a new color: dashed box and
    // "sem aula", like the empty spaces of the app.
    return (
      <div className="flex items-center gap-3 rounded-[14px] border-2 border-dashed border-border-strong bg-muted px-3 py-2">
        <CalendarOff className="size-5 shrink-0 text-muted-foreground" aria-hidden />
        <p className="min-w-0">
          <span className="font-semibold">Feriado: {entry.title}</span>
          <span className="block text-sm text-muted-foreground">Sem aula neste dia</span>
        </p>
      </div>
    );
  }

  const course = (entry.courseId && courses.get(entry.courseId)) || undefined;

  if (entry.type === "event") {
    const Icon = EVENT_ICON[entry.kind];
    return (
      <div className="flex items-center gap-3 py-0.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
        <p className="min-w-0">
          <span className="font-semibold">
            {EVENT_LABEL[entry.kind]}: {entry.title}
          </span>
          <span className="block text-sm text-muted-foreground">
            {[course?.name, entry.weight !== null && `peso ${formatPercent(entry.weight)}`].filter(Boolean).join(" · ")}
          </span>
        </p>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 py-0.5">
      {course ? (
        <CourseBadge name={course.name} position={course.position} />
      ) : (
        <span className="size-9 shrink-0 rounded-[11px] bg-muted" aria-hidden />
      )}
      <p className="min-w-0">
        <span className="font-semibold tabular-nums">
          {entry.startTime}–{entry.endTime}
        </span>{" "}
        <span className="font-semibold">{course?.name ?? "Aula"}</span>
        {entry.location && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            {entry.location}
          </span>
        )}
      </p>
    </div>
  );
}

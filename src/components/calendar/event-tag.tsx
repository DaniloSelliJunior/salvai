import { Flag } from "lucide-react";
import { CourseBadge, courseTag } from "@/components/courses/course-badge";
import type { AgendaEntry } from "@/domain/week-agenda";
import { cn } from "@/lib/utils";

export type CalendarEvent = Extract<AgendaEntry, { type: "event" }>;

export const EVENT_KIND = { exam: "Prova", assignment: "Trabalho", other: "Evento" } as const;

// What a screen reader says: "Prova P1, Cálculo Diferencial". A name that
// already starts with the kind ("Prova substitutiva") does not repeat it.
export function eventLabel(event: Pick<CalendarEvent, "kind" | "title">, courseName?: string): string {
  const kind = EVENT_KIND[event.kind];
  const named = event.title.toLowerCase().split(/\s/)[0] === kind.toLowerCase();
  return `${named ? "" : `${kind} `}${event.title}${courseName ? `, ${courseName}` : ""}`;
}

// An exam or assignment in a day of the month: the same course badge the
// lessons use, then the name, so two "P1" are told apart without the color
// (docs/especificacao.md, section 16). On a phone or tablet the tag takes the whole
// width of the cell; the name is cut with an ellipsis, the badge never is.
export function EventTag({ event, course }: { event: CalendarEvent; course?: { name: string; position: number } }) {
  const label = eventLabel(event, course?.name);
  return (
    <span
      title={label}
      className={cn(
        "-mx-1 flex min-w-0 items-center gap-0.5 rounded-[8px] border-2 border-b-[3px] text-[10px] font-semibold sm:-mx-1.5 lg:mx-0 lg:gap-1 lg:p-0.5",
        course ? courseTag(course.position) : "border-border-strong bg-surface",
      )}
    >
      <span className="sr-only">{label}</span>
      {course && <CourseBadge name={course.name} position={course.position} size="xs" />}
      <Flag className={cn("size-3 shrink-0", course && "hidden lg:block")} aria-hidden />
      <span aria-hidden className="min-w-0 truncate">
        {event.title}
      </span>
    </span>
  );
}

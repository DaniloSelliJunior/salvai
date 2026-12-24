import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { eventLabel } from "@/components/calendar/event-tag";
import { CourseBadge, courseTag } from "@/components/courses/course-badge";
import { SectionTitle } from "@/components/layout/page-header";
import type { ViewAssessment } from "@/domain/grading/grades-view";
import { formatIsoDateWithWeekday, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

// The next assessments with a date, on the overview of a course (docs/especificacao.md,
// section 7.4), with the same tag they have in the calendar.
export function NextAssessments({
  assessments,
  course,
  gradesHref,
}: {
  assessments: (ViewAssessment & { date: string })[];
  course: { name: string; position: number };
  gradesHref: string;
}) {
  return (
    <section aria-label="Próximas avaliações" className="grid gap-3 rounded-[20px] border-2 border-b-[5px] border-border p-5">
      <SectionTitle icon={<CalendarDays />}>Próximas avaliações</SectionTitle>
      {assessments.length === 0 ? (
        <p className="flex flex-wrap items-center gap-x-3 text-[15px]">
          <span>Nenhuma avaliação com data pela frente.</span>
          <Link
            href={gradesHref}
            className="inline-flex min-h-11 items-center rounded-md font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Ver notas
          </Link>
        </p>
      ) : (
        <ul className="grid gap-3">
          {assessments.map(({ id, name, kind, date, weight }) => (
            <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span
                className={cn(
                  "inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-[10px] border-2 border-b-[3px] py-1 pr-2.5 pl-1.5 text-sm font-semibold",
                  courseTag(course.position),
                )}
              >
                <span className="sr-only">{eventLabel({ kind, title: name }, course.name)}</span>
                <CourseBadge name={course.name} position={course.position} size="xs" />
                <span aria-hidden className="min-w-0 break-words">
                  {name}
                </span>
              </span>
              <span className="text-[15px] tabular-nums">
                {formatIsoDateWithWeekday(date)} · {weight === null ? "sem peso" : `peso ${formatPercent(weight)}`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

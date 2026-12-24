import Link from "next/link";
import { CalendarCheck, ChevronRight, CircleCheck, CircleX, Info, Scale, TriangleAlert } from "lucide-react";
import { AttendanceSettings, type AttendanceSettingsValues } from "@/components/grades/attendance-settings";
import { LessonItem } from "@/components/grades/lesson-item";
import { MarkAllAttended } from "@/components/grades/mark-all-attended";
import { SectionTitle } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import type { AttendanceUsage, AttendanceView } from "@/domain/attendance-view";
import type { AttendanceSituation } from "@/domain/grading/status-labels";
import { cn } from "@/lib/utils";

// The color never says it alone: icon and the whole label go with it. Green
// is only for "confirmed", so "within the limit" stays neutral.
const SITUATION: Record<
  AttendanceSituation,
  { variant: "default" | "uncertain" | "risk"; icon: React.ReactNode; badge?: string; bar: string }
> = {
  ok: { variant: "default", icon: <CircleCheck aria-hidden />, bar: "bg-muted-foreground" },
  at_limit: {
    variant: "uncertain",
    icon: <TriangleAlert aria-hidden />,
    badge: "border-highlight-edge",
    bar: "border-2 border-highlight-edge bg-highlight-soft",
  },
  exceeded: { variant: "risk", icon: <CircleX aria-hidden />, bar: "bg-risk" },
};

const SUMMARY =
  "inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md font-semibold outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden";

// The "Presença" tab of a course (docs/especificacao.md, section 7.6): how much of the
// limit is used and one mark per lesson.
export function AttendanceCard({
  view,
  courseId,
  courseHref,
  settings,
}: {
  view: AttendanceView;
  courseId: string;
  courseHref: string;
  settings: AttendanceSettingsValues;
}) {
  const { usage, missing, unmarkedIds, past, upcoming } = view;
  return (
    <section aria-label="Presença" className="grid gap-5 rounded-[20px] border-2 border-b-[5px] border-border p-5">
      <SectionTitle icon={<CalendarCheck />}>Presença</SectionTitle>
      <div className="grid gap-3">
        {usage ? (
          <Usage usage={usage} />
        ) : (
          <p className="flex items-start gap-2 text-[15px] font-semibold">
            <Info className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" aria-hidden />
            {missing.join(" ")}
          </p>
        )}
        <AttendanceSettings courseId={courseId} {...settings} />
      </div>

      {past.length + upcoming.length === 0 ? (
        <p className="text-[15px] text-muted-foreground">
          Nenhuma aula ainda: elas saem do horário da disciplina.{" "}
          <Link href={`${courseHref}#horario`} className="font-semibold text-link underline-offset-4 hover:underline">
            Ir para o horário
          </Link>
        </p>
      ) : (
        <div className="grid gap-3">
          <MarkAllAttended courseId={courseId} lessonIds={unmarkedIds} />
          {past.length > 0 ? (
            <ul aria-label="Aulas até hoje">
              {past.map((lesson) => (
                <LessonItem key={lesson.id} lesson={lesson} canMark />
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-muted-foreground">Nenhuma aula até hoje.</p>
          )}
          {upcoming.length > 0 && (
            <details className="group border-t-2 border-border pt-2">
              <summary className={SUMMARY}>
                <ChevronRight className="size-4 group-open:rotate-90" aria-hidden />
                Próximas aulas ({upcoming.length})
              </summary>
              <ul aria-label="Próximas aulas" className="mt-2">
                {upcoming.map((lesson) => (
                  <LessonItem key={lesson.id} lesson={lesson} canMark={false} />
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

// The situation in words and how much of the limit is used; also on the
// overview. The sentence that comes after it says the same as the bar.
export function UsageBar({ usage }: { usage: AttendanceUsage }) {
  const { variant, icon, badge, bar } = SITUATION[usage.situation];
  return (
    <>
      <Badge variant={variant} className={badge}>
        {icon}
        {usage.label}
      </Badge>
      <div aria-hidden className="h-4 overflow-hidden rounded-full border-2 border-border bg-muted">
        <div className={cn("h-full rounded-full", bar)} style={{ width: `${usage.usedPercent}%` }} />
      </div>
    </>
  );
}

function Usage({ usage }: { usage: AttendanceUsage }) {
  return (
    <div className="grid gap-3">
      <UsageBar usage={usage} />
      <p className="text-[15px] font-semibold tabular-nums">{usage.sentence}</p>
      <details className="text-sm">
        <summary className={cn(SUMMARY, "text-link")}>
          <Scale className="size-4" aria-hidden />
          Ver conta
        </summary>
        <ul className="grid gap-1 rounded-[14px] bg-muted px-4 py-3 break-words tabular-nums">
          {usage.calculation.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}

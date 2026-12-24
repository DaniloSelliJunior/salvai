import Link from "next/link";
import { CalendarCheck, ChevronRight, Info } from "lucide-react";
import { UsageBar } from "@/components/grades/attendance-card";
import { GRADE_STATUS_STYLE } from "@/components/grades/grades-summary";
import { SectionTitle } from "@/components/layout/page-header";
import type { AttendanceView } from "@/domain/attendance-view";
import type { GradesSummary } from "@/domain/grading/grades-view";
import { GRADE_STATUS_LABELS } from "@/domain/grading/status-labels";
import { cn } from "@/lib/utils";

// The two cards side by side on the overview of a course (docs/especificacao.md, section
// 7.4). They only repeat, shorter, what the "Notas" and "Presença" tabs show:
// the same numbers and sentences, nothing calculated here.

const LINK =
  "inline-flex min-h-11 items-center gap-1 justify-self-start self-end rounded-md text-[15px] font-semibold underline-offset-4 outline-none hover:underline focus-visible:ring-3";

// The one solid highlight card of this screen.
export function AverageCard({
  summary,
  hasAssessments,
  href,
}: {
  summary: GradesSummary | null;
  hasAssessments: boolean;
  href: string;
}) {
  return (
    <section
      aria-label="Média"
      className="grid content-between gap-1 rounded-[22px] border-b-[5px] border-feature-edge bg-feature p-6 text-on-solid"
    >
      {summary?.averageText ? (
        <div className="grid gap-1">
          <h2 className="font-sans text-[15px] font-semibold">{summary.averageLabel}</h2>
          <p className="font-display text-[56px] leading-none font-extrabold tracking-tight tabular-nums">{summary.averageText}</p>
          <p className="mt-1.5 text-[15px] tabular-nums">{summary.pointsText}</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-[15px] font-semibold [&_svg]:size-[18px] [&_svg]:shrink-0">
            {GRADE_STATUS_STYLE[summary.status].icon}
            {GRADE_STATUS_LABELS[summary.status]}
          </p>
          {summary.openWeights && <p className="text-[15px] break-words">{summary.openWeights}</p>}
          {summary.neededText && <p className="text-[15px]">{summary.neededText}</p>}
        </div>
      ) : (
        <div className="grid gap-1">
          <h2 className="text-2xl font-extrabold">{summary || !hasAssessments ? "Ainda sem notas" : "Ainda sem média"}</h2>
          {!summary && hasAssessments && <p className="text-[15px]">Nenhuma avaliação tem peso.</p>}
        </div>
      )}
      <Link href={href} className={cn(LINK, "text-on-solid focus-visible:ring-on-solid")}>
        Ver notas
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

export function AttendanceOverview({ view, href }: { view: AttendanceView; href: string }) {
  return (
    <section
      aria-label="Presença"
      className="grid content-between gap-3 rounded-[20px] border-2 border-b-[5px] border-border p-5"
    >
      <div className="grid gap-3">
        <SectionTitle icon={<CalendarCheck />}>Presença</SectionTitle>
        {view.usage ? (
          <>
            <UsageBar usage={view.usage} />
            <p className="text-[15px] font-semibold tabular-nums">{view.usage.shortSentence}</p>
          </>
        ) : (
          <p className="flex items-start gap-2 text-[15px] font-semibold">
            <Info className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" aria-hidden />
            {view.missing.join(" ")}
          </p>
        )}
      </div>
      <Link href={href} className={cn(LINK, "text-link focus-visible:ring-ring/50")}>
        Ver presença
        <ChevronRight className="size-4" aria-hidden />
      </Link>
    </section>
  );
}

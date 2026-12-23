import { CircleCheck, CircleX, Hourglass, Scale, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { GradesSummary as Summary } from "@/domain/grading/grades-view";
import { GRADE_STATUS_LABELS } from "@/domain/grading/status-labels";
import { cn } from "@/lib/utils";

// The color never says it alone: icon and the whole label go with it.
export const GRADE_STATUS_STYLE: Record<Summary["status"], { variant: "uncertain" | "ok" | "risk"; icon: React.ReactNode; className?: string }> = {
  in_progress: { variant: "uncertain", icon: <Hourglass aria-hidden /> },
  at_risk: { variant: "uncertain", icon: <TriangleAlert aria-hidden />, className: "border-highlight-edge" },
  passed: { variant: "ok", icon: <CircleCheck aria-hidden /> },
  failed: { variant: "risk", icon: <CircleX aria-hidden /> },
  failed_minimum: { variant: "risk", icon: <CircleX aria-hidden /> },
  failed_attendance: { variant: "risk", icon: <CircleX aria-hidden /> },
};

// The two cards on top of "Notas": the average on the one solid highlight
// card of the screen, and the situation with its reasons.
export function GradesSummary({ summary, action }: { summary: Summary | null; action?: React.ReactNode }) {
  const status = summary && GRADE_STATUS_STYLE[summary.status];
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <section
        aria-label="Média"
        className="grid content-center gap-1 rounded-[22px] border-b-[5px] border-feature-edge bg-feature p-6 text-on-solid lg:col-span-5"
      >
        {summary?.averageText ? (
          <>
            <p className="text-[15px] font-semibold">{summary.averageLabel}</p>
            <p className="font-display text-[56px] leading-none font-extrabold tracking-tight tabular-nums">{summary.averageText}</p>
            <p className="mt-1.5 text-[15px] tabular-nums">{summary.pointsText}</p>
          </>
        ) : (
          <>
            <p className="font-display text-2xl font-extrabold">{summary ? "Ainda sem notas" : "Ainda sem média"}</p>
            <p className="text-[15px]">
              {summary
                ? "Digite a primeira nota na lista de avaliações."
                : "Nenhuma avaliação tem peso. Preencha os pesos na lista de avaliações."}
            </p>
          </>
        )}
      </section>

      <section
        aria-labelledby="grades-situation"
        className="grid content-start gap-3 rounded-[20px] border-2 border-b-[5px] border-border p-5 lg:col-span-7"
      >
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="grades-situation" className="text-lg font-extrabold">
            Situação
          </h2>
          {summary && status ? (
            <Badge variant={status.variant} className={status.className}>
              {status.icon}
              {GRADE_STATUS_LABELS[summary.status]}
            </Badge>
          ) : (
            <span className="text-[15px] text-muted-foreground">Sem pesos, ainda não dá para dizer.</span>
          )}
        </div>
        {summary?.explanation && <p className="text-[15px] break-words">{summary.explanation}</p>}
        {/* "Precisa de X" stays neutral, without a color (section 16). */}
        {summary?.neededText && <p className="text-[15px] font-semibold">{summary.neededText}</p>}
        {summary && <Calculation lines={summary.calculation} />}
        {action}
      </section>
    </div>
  );
}

// "Ver conta": the formula with the numbers used.
export function Calculation({ lines, className }: { lines: string[]; className?: string }) {
  if (lines.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
        <Scale className="size-4" aria-hidden />
        Ver conta
      </summary>
      <ul className={cn("grid gap-1 rounded-[14px] bg-muted px-4 py-3 break-words tabular-nums", className)}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </details>
  );
}

import { Flag, GraduationCap } from "lucide-react";
import { termProgress } from "@/domain/term-progress";
import { pluralize } from "@/lib/format";

// "Semana 19 de 20" with a progress bar, on the screen's single solid
// highlight card (blue, version C). White text and bar; the colors with
// meaning (yellow, green, terracotta) stay out of it.
export function TermProgressCard({
  startDate,
  endDate,
  today,
}: {
  startDate: string;
  endDate: string;
  today: string;
}) {
  const progress = termProgress(startDate, endDate, today);
  const percent = progress.status === "during" ? progress.percent : progress.status === "after" ? 100 : 0;
  const headline =
    progress.status === "during"
      ? `Semana ${progress.week} de ${progress.totalWeeks}`
      : progress.status === "before"
        ? `Começa em ${pluralize(progress.daysUntilStart, "dia", "dias")}`
        : "Semestre encerrado";
  const detail =
    progress.status === "during"
      ? progress.daysLeft === 0
        ? "Último dia do semestre"
        : progress.daysLeft <= 14
          ? `Faltam ${pluralize(progress.daysLeft, "dia", "dias")}. Reta final!`
          : `Faltam ${pluralize(progress.daysLeft, "dia", "dias")}`
      : `${progress.totalWeeks} semanas no total`;

  return (
    <section
      aria-label="Andamento do semestre"
      className="flex flex-col gap-4 rounded-[22px] border-b-[5px] border-feature-edge bg-feature p-6 text-on-solid sm:flex-row sm:items-center sm:gap-8"
    >
      <div className="flex items-center gap-4 sm:w-72 sm:shrink-0">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-[16px] bg-on-solid/15">
          <GraduationCap className="size-8" aria-hidden />
        </span>
        <div>
          <p className="font-display text-xl font-extrabold tabular-nums">{headline}</p>
          <p className="text-sm text-on-solid/85 tabular-nums">{detail}</p>
        </div>
      </div>
      <div className="grid flex-1 gap-2">
        <div
          role="progressbar"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Parte do semestre que já passou"
          className="h-3.5 overflow-hidden rounded-full bg-on-solid/20"
        >
          <div className="h-full rounded-full bg-on-solid" style={{ width: `${percent}%` }} />
        </div>
        <p className="flex items-center gap-1.5 text-sm font-semibold text-on-solid/90 tabular-nums">
          <Flag className="size-4 shrink-0" aria-hidden />
          {progress.status === "during"
            ? `${percent}% do semestre já passou`
            : progress.status === "before"
              ? "Ainda não começou"
              : "Todas as semanas já passaram"}
        </p>
      </div>
    </section>
  );
}

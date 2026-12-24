"use client";

import { Calculator, Info, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { NOTICE } from "@/components/grades/rule-source";
import { SectionTitle } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import type { PlanRule, ReviewedRule, RuleLine } from "@/domain/reading-rule";
import { cn } from "@/lib/utils";
import { PageTag, type ReviewFile } from "./review-parts";

// "Como a média é calculada", below the assessments of a plan: the rule that
// came with the reading, one line per part, and whether it goes with the
// confirmation. What the AI wrote is always plain text.
export function RuleReview({
  file,
  plan,
  review,
  used,
  hasRule,
  adjustId,
  onUse,
  onAdjust,
  onShowPage,
}: {
  file: ReviewFile;
  plan: PlanRule;
  review: ReviewedRule | null; // null: nothing was proposed, and plan.reason says why
  used: boolean;
  hasRule: boolean; // the course already has a saved rule
  adjustId: string;
  onUse: (used: boolean) => void;
  onAdjust: () => void;
  onShowPage: (page: number) => void;
}) {
  const checks = [
    ...plan.contradictions.map((text) => `O plano se contradiz: ${text}`),
    ...(plan.notes ? [`A IA disse: ${plan.notes}`] : []),
    ...(review?.checks ?? []),
  ];
  const blocked = used && review !== null && !review.result.ok;

  return (
    <section
      aria-label="Como a média é calculada"
      className={cn("grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[20px] border-2 border-b-[5px] border-border px-4 py-4 sm:px-5", blocked && "bg-highlight-soft")}
    >
      <SectionTitle icon={<Calculator />}>Como a média é calculada</SectionTitle>

      {review ? (
        <>
          <div className="grid gap-1">
            <label className="-ml-2.5 flex min-h-11 cursor-pointer items-center gap-1 justify-self-start font-semibold">
              <span className="flex size-11 shrink-0 items-center justify-center">
                <input
                  type="checkbox"
                  checked={used}
                  onChange={(event) => onUse(event.currentTarget.checked)}
                  aria-describedby={hasRule ? "rule-replaces" : undefined}
                  className="size-5 cursor-pointer accent-link"
                />
              </span>
              Usar esta regra
            </label>
            {hasRule && (
              <p id="rule-replaces" className="flex items-start gap-1.5 text-sm sm:pl-[38px]">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                {used
                  ? "Confirmar substitui a regra que a disciplina já tem."
                  : "A disciplina já tem uma regra salva. Marcar substitui a atual."}
              </p>
            )}
          </div>
          <ul aria-label="Partes da média" className={cn("divide-y-2 divide-border rounded-[14px] border-2 border-border bg-surface", !used && "text-faded")}>
            {[...review.parts, ...review.exams].map((line) => (
              <Line key={line.key} line={line} exam={review.exams.includes(line)} dimmed={!used} />
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{review.general}</p>
        </>
      ) : (
        <div className="grid gap-2">
          <p className="flex items-start gap-2 text-[15px] font-semibold">
            <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden />
            <span className="min-w-0 break-words">{plan.reason}</span>
          </p>
          <p className="text-sm text-muted-foreground">Nenhuma regra foi proposta. Você pode montar a regra depois, na aba Notas.</p>
        </div>
      )}

      {checks.length > 0 && (
        <div className={NOTICE}>
          <TriangleAlert aria-hidden />
          <div className="grid min-w-0 gap-1">
            <p className="font-bold">Confira isto</p>
            <ul className="grid gap-1">
              {checks.map((text) => (
                <li key={text} className="break-words">
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {plan.text && (
        <details open={review === null} className="text-[15px]">
          <summary className="min-h-11 content-center cursor-pointer font-semibold text-link">O que o plano diz</summary>
          <div className="grid justify-items-start gap-2 pt-1">
            <p className="max-w-full break-words whitespace-pre-line">{plan.text.text}</p>
            <PageTag file={file} page={plan.text.page} onShowPage={onShowPage} />
          </div>
        </details>
      )}

      {review && (
        <Button id={adjustId} variant="link" className="justify-self-start px-0" onClick={onAdjust}>
          <SlidersHorizontal aria-hidden />
          Ajustar a regra
        </Button>
      )}
    </section>
  );
}

function Line({ line, exam, dimmed }: { line: RuleLine; exam: boolean; dimmed: boolean }) {
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="font-semibold break-words">{line.name}</p>
        <p className={cn("text-sm break-words", !dimmed && "text-muted-foreground")}>{line.text}</p>
      </div>
      {!exam && <p className="shrink-0 font-semibold tabular-nums">{line.weight ?? "sem peso"}</p>}
    </li>
  );
}

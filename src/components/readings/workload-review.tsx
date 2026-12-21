"use client";

import { CircleCheck, Info } from "lucide-react";
import { Field } from "@/components/forms/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ReviewedWorkload, WorkloadReviewState } from "@/domain/reading-review";
import { cn } from "@/lib/utils";
import { FlagList, PageTag, type ReviewFile } from "./review-parts";

// The workload of the course in the review of a plan: always a field, filled
// with the hours read, with the text copied from the plan and its page. When
// the course already has a workload, that one stays, and the box says so.
export function WorkloadReview({
  file,
  state,
  review,
  onChange,
  onShowPage,
}: {
  file: ReviewFile;
  state: WorkloadReviewState;
  review: ReviewedWorkload;
  onChange: (state: WorkloadReviewState) => void;
  onShowPage: (page: number) => void;
}) {
  const { kept } = review;
  const accepted = review.flags.length > 0 && state.accepted;
  const source = state.text ? `No plano: “${state.text}”.` : "O plano não informa a carga horária.";

  return (
    <section
      aria-label="Carga horária"
      className={cn(
        "grid gap-3 rounded-[20px] border-2 border-b-[5px] border-border px-4 py-4 sm:px-5",
        review.pending && "bg-highlight-soft",
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span className="min-w-0 break-words">{source}</span>
        {state.text && <PageTag file={file} page={state.page} onShowPage={onShowPage} />}
      </div>
      {kept ? (
        <p className="flex items-start gap-1.5 text-[15px]">
          <Info className="mt-1 size-4 shrink-0" aria-hidden />
          {kept.differs
            ? `A disciplina já tem ${kept.hours} h de carga horária, diferente do plano. Confirmar mantém as ${kept.hours} h.`
            : `A disciplina já tem ${kept.hours} h de carga horária. Confirmar não muda esse valor.`}
        </p>
      ) : (
        <>
          <div className="sm:max-w-60">
            <Field
              name="workload"
              label="Carga horária (horas)"
              inputMode="numeric"
              value={state.value}
              onChange={(event) => onChange({ ...state, value: event.currentTarget.value, accepted: false })}
              error={review.error ?? undefined}
              hint="Ex.: 60. Vazio = sem carga horária."
            />
          </div>
          {review.flags.length > 0 && <FlagList flags={review.flags} accepted={accepted} />}
          {review.flags.length > 0 && !review.error && !accepted && (
            <Button
              variant="outline"
              className="justify-self-start"
              onClick={() => onChange({ ...state, accepted: true })}
            >
              <CircleCheck aria-hidden />
              Deixar sem carga horária
            </Button>
          )}
          {accepted && (
            <Badge variant="ok">
              <CircleCheck aria-hidden />
              Conferido por você
            </Badge>
          )}
        </>
      )}
    </section>
  );
}

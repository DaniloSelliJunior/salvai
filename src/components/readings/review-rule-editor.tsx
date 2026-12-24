"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check } from "lucide-react";
import { StayDialog } from "@/components/forms/stay-dialog";
import { RuleFields, useFirstProblem } from "@/components/grades/rule-editor/rule-fields";
import { Button } from "@/components/ui/button";
import { type EditorAssessment, type EditorState, editorToRule } from "@/domain/grading/rule-editor";
import { type ProposalFlags, remainingFlags } from "@/domain/grading/rule-proposal";
import type { PlanRule } from "@/domain/reading-rule";
import { PageTag, type ReviewFile } from "./review-parts";

export type RuleDraft = { state: EditorState; flags: ProposalFlags };

// "Ajustar a regra": the rule form in the place of the review, over
// assessments that are not saved yet. Saves nothing: "Usar esta regra" gives
// the rule back to the review, whose "Confirmar" saves everything. The state
// lives in the review, so that leaving the page also asks about it.
export function ReviewRuleEditor({
  draft,
  changed,
  file,
  text,
  assessments,
  minimumAttendance,
  onChange,
  onUse,
  onCancel,
  onShowPage,
}: {
  draft: RuleDraft;
  changed: boolean; // since it opened
  file: ReviewFile;
  text: PlanRule["text"];
  assessments: EditorAssessment[];
  minimumAttendance: number | null;
  onChange: (update: (draft: RuleDraft) => RuleDraft) => void;
  onUse: () => void;
  onCancel: () => void;
  onShowPage: (page: number) => void;
}) {
  const form = useRef<HTMLFormElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [tries, setTries] = useState(0);
  const [asking, setAsking] = useState(false);
  const result = editorToRule(draft.state, { assessments, minimumAttendance });

  useFirstProblem(form, tries);
  // It takes the place of the review: the focus and the page go to its top.
  useEffect(() => heading.current?.focus(), []);

  const cancel = () => (changed ? setAsking(true) : onCancel());

  return (
    <form
      ref={form}
      aria-label="Regra de média"
      noValidate
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (result.ok) onUse();
        else setTries((count) => count + 1);
      }}
    >
      <div className="grid justify-items-start gap-3">
        <Button variant="outline" onClick={cancel}>
          <ArrowLeft aria-hidden />
          Voltar para a revisão
        </Button>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-extrabold tracking-tight outline-none">
          Ajustar a regra
        </h2>
        <p className="text-[15px] text-muted-foreground">Nada é salvo aqui: a regra vai junto quando você confirmar a leitura.</p>
      </div>

      {text && (
        <section aria-label="O que o plano diz" className="grid justify-items-start gap-2 rounded-[20px] border-2 border-b-[5px] border-border bg-muted p-5">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-bold">O que o plano diz</h3>
            <PageTag file={file} page={text.page} onShowPage={onShowPage} />
          </div>
          <p className="max-w-full text-[15px] break-words whitespace-pre-line">{text.text}</p>
        </section>
      )}

      <RuleFields
        state={draft.state}
        flags={draft.flags}
        errors={tries > 0 && !result.ok ? result.errors : {}}
        assessments={assessments}
        minimumAttendance={minimumAttendance}
        onChange={(update) =>
          onChange((now) => {
            const state = update(now.state);
            return { state, flags: remainingFlags(now.flags, now.state, state) };
          })
        }
      />

      <div className="flex flex-wrap justify-end gap-3 max-sm:grid">
        <Button variant="outline" onClick={cancel}>
          Cancelar
        </Button>
        <Button type="submit" className="max-sm:order-first">
          <Check aria-hidden />
          Usar esta regra
        </Button>
      </div>

      <StayDialog
        open={asking}
        title="Descartar os ajustes da regra?"
        description="A regra volta a ser a de antes. O resto da revisão continua como está."
        stay="Continuar ajustando"
        go="Descartar ajustes"
        onStay={() => setAsking(false)}
        onGo={onCancel}
      />
    </form>
  );
}

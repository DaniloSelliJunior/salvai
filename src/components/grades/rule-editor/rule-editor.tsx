"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { saveGradingRuleWithLinksAction } from "@/actions/grades";
import type { GradingRuleResponse } from "@/ai/grading-rule";
import { FieldError } from "@/components/forms/field";
import { StayDialog } from "@/components/forms/stay-dialog";
import { UnsavedGuard } from "@/components/forms/unsaved-guard";
import { flaggedControl, flaggedTitles } from "@/components/grades/rule-editor/fields";
import { PlanText } from "@/components/grades/rule-editor/plan-text";
import { ProposalNotice } from "@/components/grades/rule-editor/proposal-notice";
import { RuleFields, useFirstProblem } from "@/components/grades/rule-editor/rule-fields";
import { NOTICE, type PlanRuleText } from "@/components/grades/rule-source";
import { Button, buttonVariants } from "@/components/ui/button";
import type { GradingRule } from "@/domain/grading/rule";
import {
  type EditorAssessment,
  type EditorErrors,
  type EditorState,
  editorToRule,
  initialEditorState,
  outsideAssessments,
  outsideText,
} from "@/domain/grading/rule-editor";
import { type ProposalFlags, proposalToEditor, remainingFlags } from "@/domain/grading/rule-proposal";
import { cn } from "@/lib/utils";

const newId = () => crypto.randomUUID();

type Screen = {
  state: EditorState;
  flags: ProposalFlags; // "Confira", by field
  // The proposal of the AI on the screen, with what was there before it.
  proposal: { count: number; notes: string | null; previous: EditorState } | null;
};

// The form that builds the grading rule and links each assessment to it
// (docs/especificacao.md, section 7.6). Everything lives here until "Salvar regra"; what
// each button does is in src/domain/grading/rule-editor.ts.
export function RuleEditor({
  courseId,
  gradesHref,
  rule,
  isDefaultRule,
  savedRuleInvalid,
  assessments,
  minimumAttendance,
  planRule,
}: {
  courseId: string;
  gradesHref: string;
  rule: GradingRule | null;
  isDefaultRule: boolean;
  savedRuleInvalid: boolean;
  assessments: EditorAssessment[];
  minimumAttendance: number | null;
  planRule: PlanRuleText | null;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => initialEditorState({ rule, isDefaultRule, assessments }));
  const [screen, setScreen] = useState<Screen>({ state: initial, flags: {}, proposal: null });
  const { state, flags, proposal } = screen;
  // Field errors show up on the first try to save and then follow the typing.
  const [tries, setTries] = useState(0);
  const [refused, setRefused] = useState<EditorErrors>({}); // by the server
  const [pending, startTransition] = useTransition();
  // "Salvar com N campos por conferir?"; N stays while the dialog closes.
  const [asking, setAsking] = useState({ open: false, count: 0 });
  const goesToFlag = useRef(false);
  const [saved, setSaved] = useState(false); // on the way to Notas

  const result = editorToRule(state, { assessments, minimumAttendance });
  const errors = tries > 0 && !result.ok ? result.errors : refused;
  const change = (update: (state: EditorState) => EditorState) => {
    setRefused({});
    setScreen((now) => {
      const next = update(now.state);
      return { ...now, state: next, flags: remainingFlags(now.flags, now.state, next) };
    });
  };
  const show = (next: Screen) => {
    setTries(0);
    setRefused({});
    setScreen(next);
  };
  // Only fills the form: "Salvar regra" is still what saves.
  const showProposal = (response: GradingRuleResponse) =>
    show({
      ...proposalToEditor({ response, assessments, minimumAttendance, base: state, newId }),
      proposal: { count: (proposal?.count ?? 0) + 1, notes: response.notes, previous: state },
    });

  useFirstProblem(form, tries);

  function save(unchecked = false) {
    if (!result.ok) return setTries((count) => count + 1);
    setTries(0);
    const count = flaggedTitles(form.current).length;
    if (count > 0 && !unchecked) return setAsking({ open: true, count });
    const { rule, links } = result;
    startTransition(async () => {
      try {
        const answer = await saveGradingRuleWithLinksAction(courseId, { rule, links });
        if (!answer.done) return setRefused(answer.errors);
        setSaved(true);
        router.push(gradesHref);
      } catch {
        setRefused({ form: "Não foi possível salvar a regra. Nada foi alterado. Tente de novo." });
      }
    });
  }

  const typed = JSON.stringify(state);
  const changed = typed !== JSON.stringify(initial);

  return (
    <form
      ref={form}
      aria-label="Regra de média"
      noValidate
      className="grid min-w-0 gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) save();
      }}
    >
      <Link
        href={gradesHref}
        className="inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-md font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <ArrowLeft className="size-[18px]" aria-hidden />
        Voltar para Notas
      </Link>
      <FieldError id="rule-error" message={errors.form} />
      {savedRuleInvalid && (
        <p className={NOTICE}>
          <TriangleAlert aria-hidden />
          <span className="min-w-0">
            A regra salva não pôde ser lida por esta versão. Montar de novo vai substituí-la.
          </span>
        </p>
      )}

      {proposal && (
        <ProposalNotice
          key={proposal.count}
          notes={proposal.notes}
          onUndo={() => show({ state: proposal.previous, flags: {}, proposal: null })}
        />
      )}

      {planRule && (
        <PlanText
          courseId={courseId}
          planRule={planRule}
          typed={typed}
          asksFirst={!isDefaultRule || changed}
          onProposal={showProposal}
        />
      )}

      <RuleFields
        state={state}
        flags={flags}
        errors={errors}
        assessments={assessments}
        minimumAttendance={minimumAttendance}
        onChange={change}
      />

      <div className="flex flex-wrap justify-end gap-3 max-sm:grid">
        <Link href={gradesHref} className={cn(buttonVariants({ variant: "outline" }))}>
          Cancelar
        </Link>
        <Button type="submit" disabled={pending} className="max-sm:order-first">
          {pending ? "Salvando…" : "Salvar regra"}
        </Button>
      </div>

      <UnsavedGuard hasChanges={() => changed && !saved} />
      <StayDialog
        open={asking.open}
        title={`Salvar com ${asking.count} ${asking.count === 1 ? "campo" : "campos"} por conferir?`}
        description={outsideText(outsideAssessments(state, assessments))}
        stay="Voltar e conferir"
        go="Salvar mesmo assim"
        onStay={(byButton) => {
          goesToFlag.current = byButton;
          setAsking((now) => ({ ...now, open: false }));
        }}
        onGo={() => {
          goesToFlag.current = false;
          setAsking((now) => ({ ...now, open: false }));
          save(true);
        }}
        finalFocus={() => {
          const first = goesToFlag.current && flaggedTitles(form.current)[0];
          return first ? flaggedControl(first) : true;
        }}
      />
    </form>
  );
}

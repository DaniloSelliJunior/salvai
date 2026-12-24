"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Sparkles } from "lucide-react";
import { acceptAiPrivacyAction, proposeGradingRuleAction } from "@/actions/rule-proposal";
import type { GradingRuleResponse } from "@/ai/grading-rule";
import { AiPrivacyDialog } from "@/components/forms/ai-privacy-dialog";
import { choiceStyle } from "@/components/forms/choice-style";
import { FieldError } from "@/components/forms/field";
import type { PlanRuleText } from "@/components/grades/rule-source";
import { SectionTitle } from "@/components/layout/page-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

type Props = {
  courseId: string;
  planRule: PlanRuleText;
  typed: string; // what the form holds now, to notice typing during the call
  asksFirst: boolean; // the screen has something a proposal would replace
  onProposal: (response: GradingRuleResponse) => void;
};

// The rule as the plan writes it, always as plain text, and the button that
// asks the AI to fill the form from it (docs/especificacao.md, section 7.6).
export function PlanText({ courseId, planRule: { text, page, materialId }, typed, asksFirst, onProposal }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [askPrivacy, setAskPrivacy] = useState(false);
  // "Trocar o que está na tela?": before the call, or with its answer in
  // hand when the student typed meanwhile.
  const [asking, setAsking] = useState<{ response: GradingRuleResponse | null } | null>(null);
  const goesToNotice = useRef(false);
  const latest = useRef(typed);
  useEffect(() => {
    latest.current = typed;
  }, [typed]);

  async function propose(acceptPrivacy = false) {
    const sent = typed;
    setAskPrivacy(false);
    setError(undefined);
    setPending(true);
    try {
      if (acceptPrivacy) await acceptAiPrivacyAction();
      const answer = await proposeGradingRuleAction(courseId);
      if (answer.status === "privacy_required") setAskPrivacy(true);
      if (answer.status === "failed") setError(answer.message);
      if (answer.status === "proposed") {
        if (latest.current === sent) onProposal(answer.response);
        else setAsking({ response: answer.response });
      }
    } catch {
      setError("Sem conexão com o app. Ele está rodando?");
    } finally {
      setPending(false);
    }
  }

  function replace() {
    const response = asking?.response;
    goesToNotice.current = Boolean(response);
    setAsking(null);
    if (response) onProposal(response);
    else void propose();
  }

  return (
    <section aria-label="O que o plano diz" className="grid gap-3 rounded-[20px] border-2 border-b-[5px] border-border bg-muted p-5">
      <div className="flex flex-wrap items-center gap-3">
        <SectionTitle icon={<BookOpen />}>O que o plano diz</SectionTitle>
        {page !== null && (
          <Badge
            variant="source"
            render={
              <a
                href={`/api/materials/${materialId}/file#page=${page}`}
                target="_blank"
                rel="noopener"
                title={`Abrir o plano na página ${page}`}
              />
            }
          >
            p. {page}
          </Badge>
        )}
      </div>
      <p className="text-[15px] break-words whitespace-pre-line">{text}</p>
      <p className="text-sm text-muted-foreground">
        Texto copiado do plano pela leitura. A conta é sempre feita pelo app, com o que você confirmar abaixo.
      </p>

      <div className="flex items-center gap-x-4 gap-y-2 max-sm:flex-wrap">
        <Button
          variant="outline"
          className={choiceStyle(true, "shrink-0 px-5 text-[15px] hover:bg-link-soft hover:text-link aria-disabled:pointer-events-none aria-disabled:opacity-50")}
          disabled={pending}
          focusableWhenDisabled
          aria-busy={pending}
          onClick={() => {
            goesToNotice.current = false;
            if (asksFirst) setAsking({ response: null });
            else void propose();
          }}
        >
          <Sparkles aria-hidden />
          {pending ? "Propondo…" : "Propor regra com IA"}
        </Button>
        <div className="grid min-w-0 gap-1">
          <FieldError id="proposal-error" message={error} />
          <p className="text-sm text-muted-foreground">
            Envia este texto e os nomes e tipos das avaliações ao Google (não o arquivo nem as notas). Gasta 1 das 20 chamadas gratuitas do dia. Nada é salvo sem você.
          </p>
        </div>
        <span aria-live="polite" className="sr-only">
          {pending && "A IA está propondo a regra."}
        </span>
      </div>

      <AiPrivacyDialog
        open={askPrivacy}
        sends="text"
        pending={pending}
        onCancel={() => setAskPrivacy(false)}
        onAccept={() => void propose(true)}
      />
      <AlertDialog open={asking !== null} onOpenChange={(next) => !next && setAsking(null)}>
        {/* The notice of the proposal takes the focus on its own. */}
        <AlertDialogContent finalFocus={() => !goesToNotice.current}>
          <AlertDialogHeader>
            <AlertDialogTitle>Trocar o que está na tela pela proposta da IA?</AlertDialogTitle>
            <AlertDialogDescription>O que você digitou aqui será substituído. Nada é salvo.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant="outline" onClick={replace}>
              Trocar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

"use client";

import { useEffect } from "react";
import { CircleCheck, ListChecks, Plus, SlidersHorizontal, TriangleAlert } from "lucide-react";
import { FieldError } from "@/components/forms/field";
import { ComponentRow } from "@/components/grades/rule-editor/component-row";
import { RecoveryCard, SubstituteCard } from "@/components/grades/rule-editor/exam-cards";
import { EditorCard, EditorField } from "@/components/grades/rule-editor/fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  type EditorAssessment,
  type EditorErrors,
  type EditorState,
  addComponent,
  linkAssessment,
  outsideAssessments,
  removeComponent,
  unlinkItem,
  updateComponent,
  weightsSum,
} from "@/domain/grading/rule-editor";
import type { ProposalFlags } from "@/domain/grading/rule-proposal";
import { formatPercent } from "@/lib/format";

const newId = () => crypto.randomUUID();

// The cards of the rule form, the same in "Editar regra" (rule-editor.tsx)
// and in the review of a plan (readings/review-rule-editor.tsx).
export function RuleFields({
  state,
  flags,
  errors,
  assessments,
  minimumAttendance,
  onChange,
}: {
  state: EditorState;
  flags: ProposalFlags; // "Confira", by field
  errors: EditorErrors;
  assessments: EditorAssessment[];
  minimumAttendance: number | null;
  onChange: (update: (state: EditorState) => EditorState) => void;
}) {
  const byId = new Map(assessments.map((assessment) => [assessment.id, assessment]));
  const outside = outsideAssessments(state, assessments);
  const weights = weightsSum(state);
  const cards = { state, assessments, errors, flags };

  return (
    <>
      <EditorCard title="Geral" icon={<SlidersHorizontal />}>
        <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
          <EditorField
            label="Notas de 0 a"
            inputMode="decimal"
            value={state.scale}
            onChange={(scale) => onChange((s) => ({ ...s, scale }))}
            error={errors.scale}
            flag={flags.scale}
          />
          <EditorField
            label="Média para aprovar"
            inputMode="decimal"
            value={state.passingGrade}
            onChange={(passingGrade) => onChange((s) => ({ ...s, passingGrade }))}
            error={errors.passingGrade}
            flag={flags.passingGrade}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          A presença mínima fica na aba Presença (
          {minimumAttendance === null ? "ainda não definida" : formatPercent(minimumAttendance)}).
        </p>
      </EditorCard>

      <EditorCard title="Componentes da média" icon={<ListChecks />}>
        <Badge
          variant={weights.complete ? "neutral" : "uncertain"}
          className={weights.complete ? undefined : "border-highlight-edge"}
          aria-live="polite"
        >
          {weights.complete ? <CircleCheck aria-hidden /> : <TriangleAlert aria-hidden />}
          Pesos somam {weights.percent.toLocaleString("pt-BR")}%
        </Badge>
        {state.components.length > 0 && (
          <ul className="divide-y-2 divide-border">
            {state.components.map((component) => (
              <ComponentRow
                key={component.id}
                component={component}
                assessments={byId}
                free={outside}
                errors={errors}
                flags={flags}
                onChange={(values) => onChange((s) => updateComponent(s, component.id, values))}
                onLink={(assessment) => onChange((s) => linkAssessment(s, component.id, assessment, newId))}
                onUnlink={(itemId) => onChange((s) => unlinkItem(s, component.id, itemId))}
                onRemove={() => onChange((s) => removeComponent(s, component.id))}
              />
            ))}
          </ul>
        )}
        <FieldError id="components-error" message={errors.components} />
        <Button variant="outline" className="justify-self-start" onClick={() => onChange((s) => addComponent(s, newId()))}>
          <Plus aria-hidden />
          Adicionar componente
        </Button>
        {outside.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Avaliações fora da regra: {outside.map((assessment) => assessment.name).join(", ")}
          </p>
        )}
      </EditorCard>

      <SubstituteCard {...cards} onChange={(values) => onChange((s) => ({ ...s, substitute: { ...s.substitute, ...values } }))} />
      <RecoveryCard
        {...cards}
        minimumAttendance={minimumAttendance}
        onChange={(values) => onChange((s) => ({ ...s, complementary: { ...s.complementary, ...values } }))}
      />
    </>
  );
}

// Takes the student to the first problem of the form, on each refused try.
export function useFirstProblem(form: React.RefObject<HTMLFormElement | null>, tries: number) {
  useEffect(() => {
    if (tries === 0) return;
    const first = form.current?.querySelector<HTMLElement>("[aria-invalid=true], [role=alert]");
    if (first?.matches("[aria-invalid]")) first.focus();
    else first?.scrollIntoView?.({ block: "center" });
  }, [form, tries]);
}

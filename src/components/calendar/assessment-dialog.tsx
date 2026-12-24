"use client";

import type { Action } from "@/components/forms/field";
import { Field, SelectField } from "@/components/forms/field";
import { DateField } from "@/components/forms/date-field";
import { FormDialog } from "@/components/forms/form-dialog";

const KINDS = [
  { value: "exam", label: "Prova" },
  { value: "assignment", label: "Trabalho" },
];

type AssessmentValues = { name: string; kind: string; date: string | null; weight: number | null };

// The weight is stored as a fraction (0.3) and typed as a percentage ("30").
const percentText = (weight: number | null) =>
  weight === null ? "" : String(Math.round(weight * 1000) / 10).replace(".", ",");

// With `assessment`, edits it (pencil button in its row).
export function AssessmentDialog({
  action,
  term,
  assessment,
}: {
  action: Action;
  term: { startDate: string; endDate: string };
  assessment?: AssessmentValues;
}) {
  return (
    <FormDialog
      action={action}
      mode={assessment ? "edit" : "add"}
      trigger={assessment ? `Editar ${assessment.name}` : "Adicionar avaliação"}
      initial={
        assessment && {
          name: assessment.name,
          kind: assessment.kind,
          date: assessment.date ?? "",
          weight: percentText(assessment.weight),
        }
      }
      title={assessment ? "Editar avaliação" : "Adicionar avaliação"}
      description="Provas e trabalhos com data aparecem no calendário. Data e peso podem ficar vazios se o plano não disser."
      submit={{ label: assessment ? "Salvar alterações" : "Salvar avaliação", pending: "Salvando…" }}
    >
      {({ values, errors }) => (
        <>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field
              name="name"
              label="Nome"
              placeholder="P1"
              required
              maxLength={80}
              defaultValue={values.name}
              error={errors.name}
            />
            <SelectField name="kind" label="Tipo" items={KINDS} defaultValue={values.kind ?? "exam"} error={errors.kind} />
          </div>
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <DateField
              name="date"
              label="Data (opcional)"
              min={term.startDate}
              max={term.endDate}
              defaultValue={values.date}
              error={errors.date}
            />
            <Field
              name="weight"
              label="Peso em % (opcional)"
              inputMode="decimal"
              placeholder="30"
              maxLength={6}
              defaultValue={values.weight}
              error={errors.weight}
            />
          </div>
        </>
      )}
    </FormDialog>
  );
}

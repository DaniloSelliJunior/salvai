"use client";

import type { Action } from "@/components/forms/field";
import { Field, SelectField } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";

const KINDS = [
  { value: "exam", label: "Prova" },
  { value: "assignment", label: "Trabalho" },
];

export function AssessmentDialog({ action, term }: { action: Action; term: { startDate: string; endDate: string } }) {
  return (
    <FormDialog
      action={action}
      trigger="Adicionar avaliação"
      title="Adicionar avaliação"
      description="Provas e trabalhos com data aparecem no calendário. Data e peso podem ficar vazios se o plano não disser."
      submit={{ label: "Salvar avaliação", pending: "Salvando…" }}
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
            <Field
              name="date"
              label="Data (opcional)"
              type="date"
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

"use client";

import type { Action } from "@/components/forms/field";
import { Field } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";

export function HolidayDialog({ action, term }: { action: Action; term: { startDate: string; endDate: string } }) {
  return (
    <FormDialog
      action={action}
      trigger="Adicionar feriado"
      title="Adicionar feriado"
      description="Não há aula no feriado: as aulas desse dia saem de todas as disciplinas."
      submit={{ label: "Salvar feriado", pending: "Salvando…" }}
    >
      {({ values, errors }) => (
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            name="title"
            label="Nome"
            placeholder="Independência"
            required
            maxLength={80}
            defaultValue={values.title}
            error={errors.title}
          />
          <Field
            name="date"
            label="Data"
            type="date"
            required
            min={term.startDate}
            max={term.endDate}
            defaultValue={values.date}
            error={errors.date}
          />
        </div>
      )}
    </FormDialog>
  );
}

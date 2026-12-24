"use client";

import type { Action } from "@/components/forms/field";
import { Field } from "@/components/forms/field";
import { DateField } from "@/components/forms/date-field";
import { FormDialog } from "@/components/forms/form-dialog";
import { holidayName } from "@/lib/format";

// With `holiday`, edits it (pencil button in its row).
export function HolidayDialog({
  action,
  term,
  holiday,
}: {
  action: Action;
  term: { startDate: string; endDate: string };
  holiday?: { title: string; date: string };
}) {
  return (
    <FormDialog
      action={action}
      mode={holiday ? "edit" : "add"}
      trigger={holiday ? `Editar ${holidayName(holiday)}` : "Adicionar feriado"}
      initial={holiday}
      title={holiday ? "Editar feriado" : "Adicionar feriado"}
      description="Não há aula no feriado: as aulas desse dia saem de todas as disciplinas."
      submit={{ label: holiday ? "Salvar alterações" : "Salvar feriado", pending: "Salvando…" }}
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
          <DateField
            name="date"
            label="Data"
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

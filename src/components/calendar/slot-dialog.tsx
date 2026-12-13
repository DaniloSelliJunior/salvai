"use client";

import type { Action } from "@/components/forms/field";
import { Field, SelectField } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";

const WEEKDAYS = [
  { value: "1", label: "Segunda" },
  { value: "2", label: "Terça" },
  { value: "3", label: "Quarta" },
  { value: "4", label: "Quinta" },
  { value: "5", label: "Sexta" },
  { value: "6", label: "Sábado" },
  { value: "7", label: "Domingo" },
];

// One weekly class of the course. The lessons are generated from it.
export function SlotDialog({ action, term }: { action: Action; term: { startDate: string; endDate: string } }) {
  return (
    <FormDialog
      action={action}
      trigger="Adicionar horário"
      title="Adicionar horário"
      description="As aulas são geradas a partir do horário, toda semana, pulando os feriados."
      submit={{ label: "Salvar horário", pending: "Salvando…" }}
    >
      {({ values, errors }) => (
        <>
          <SelectField
            name="weekday"
            label="Dia da semana"
            items={WEEKDAYS}
            defaultValue={values.weekday ?? "1"}
            error={errors.weekday}
          />
          <div className="grid items-start gap-5 sm:grid-cols-2">
            <Field name="startTime" label="Início" type="time" required defaultValue={values.startTime} error={errors.startTime} />
            <Field name="endTime" label="Fim" type="time" required defaultValue={values.endTime} error={errors.endTime} />
          </div>
          <Field
            name="location"
            label="Local (opcional)"
            placeholder="Sala 12"
            maxLength={80}
            defaultValue={values.location}
            error={errors.location}
          />
          <fieldset className="grid gap-3">
            <legend className="text-sm font-medium">Validade (opcional)</legend>
            <p className="text-sm text-muted-foreground">
              Vazia, vale o semestre inteiro. Se o horário mudou no meio do semestre, cadastre o novo com
              &quot;Válido de&quot; na data da troca, e o antigo com &quot;Válido até&quot; a véspera.
            </p>
            <div className="grid items-start gap-5 sm:grid-cols-2">
              <Field
                name="validFrom"
                label="Válido de"
                type="date"
                min={term.startDate}
                max={term.endDate}
                defaultValue={values.validFrom}
                error={errors.validFrom}
              />
              <Field
                name="validUntil"
                label="Válido até"
                type="date"
                min={term.startDate}
                max={term.endDate}
                defaultValue={values.validUntil}
                error={errors.validUntil}
              />
            </div>
          </fieldset>
        </>
      )}
    </FormDialog>
  );
}

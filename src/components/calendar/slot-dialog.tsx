"use client";

import type { Action } from "@/components/forms/field";
import { Field, SelectField } from "@/components/forms/field";
import { DateField } from "@/components/forms/date-field";
import { FormDialog } from "@/components/forms/form-dialog";
import { slotName } from "@/domain/slot-conflict";

export const WEEKDAYS = [
  { value: "1", label: "Segunda" },
  { value: "2", label: "Terça" },
  { value: "3", label: "Quarta" },
  { value: "4", label: "Quinta" },
  { value: "5", label: "Sexta" },
  { value: "6", label: "Sábado" },
  { value: "7", label: "Domingo" },
];

type SlotValues = {
  weekday: number;
  startTime: string;
  endTime: string;
  location: string | null;
  validFrom: string | null;
  validUntil: string | null;
};

// One weekly class of the course. The lessons are generated from it. With
// `slot`, edits that slot (pencil button in its row).
export function SlotDialog({
  action,
  term,
  slot,
}: {
  action: Action;
  term: { startDate: string; endDate: string };
  slot?: SlotValues;
}) {
  return (
    <FormDialog
      action={action}
      mode={slot ? "edit" : "add"}
      trigger={slot ? `Editar horário de ${slotName(slot)}` : "Adicionar horário"}
      initial={
        slot && {
          weekday: String(slot.weekday),
          startTime: slot.startTime,
          endTime: slot.endTime,
          location: slot.location ?? "",
          validFrom: slot.validFrom ?? "",
          validUntil: slot.validUntil ?? "",
        }
      }
      title={slot ? "Editar horário" : "Adicionar horário"}
      description={
        slot
          ? "As aulas deste horário são recalculadas ao salvar."
          : "As aulas são geradas a partir do horário, toda semana, pulando os feriados."
      }
      submit={{ label: slot ? "Salvar alterações" : "Salvar horário", pending: "Salvando…" }}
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
              Vazia, vale o semestre inteiro. Se o horário mudou no meio do semestre, use
              &quot;Trocar a partir de…&quot;, ao lado do lápis, na lista de horários.
            </p>
            <div className="grid items-start gap-5 sm:grid-cols-2">
              <DateField
                name="validFrom"
                label="Válido de"
                min={term.startDate}
                max={term.endDate}
                defaultValue={values.validFrom}
                error={errors.validFrom}
              />
              <DateField
                name="validUntil"
                label="Válido até"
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

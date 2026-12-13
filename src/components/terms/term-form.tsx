"use client";

import { Button } from "@/components/ui/button";
import { DateField } from "@/components/forms/date-field";
import { Field, FieldError, useFormAction, type Action } from "@/components/forms/field";

export function TermForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useFormAction(action);
  return (
    <form action={formAction} className="grid gap-5">
      <Field
        name="name"
        label="Nome"
        placeholder="2027/1"
        required
        maxLength={40}
        defaultValue={state.values.name}
        error={state.errors.name}
      />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DateField
          name="startDate"
          label="Início"
          required
          defaultValue={state.values.startDate}
          error={state.errors.startDate}
        />
        <DateField
          name="endDate"
          label="Fim"
          required
          defaultValue={state.values.endDate}
          error={state.errors.endDate}
        />
      </div>
      <FieldError id="form-error" message={state.errors.form} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Criando…" : "Criar semestre"}
        </Button>
      </div>
    </form>
  );
}

"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError, useFormAction, type Action } from "@/components/forms/field";
import { TermDates } from "@/components/terms/term-dates";

export function TermForm({ action, today }: { action: Action; today: string }) {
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
      <TermDates values={state.values} errors={state.errors} today={today} />
      <FieldError id="form-error" message={state.errors.form} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Criando…" : "Criar semestre"}
        </Button>
      </div>
    </form>
  );
}

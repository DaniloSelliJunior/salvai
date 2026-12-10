"use client";

import { Button } from "@/components/ui/button";
import { Field, FieldError, useFormAction, type Action } from "@/components/forms/field";

export function CourseForm({ action }: { action: Action }) {
  const [state, formAction, pending] = useFormAction(action);
  return (
    <form action={formAction} className="grid gap-5">
      <Field
        name="name"
        label="Nome"
        placeholder="Cálculo I"
        required
        maxLength={80}
        defaultValue={state.values.name}
        error={state.errors.name}
      />
      <Field
        name="professor"
        label="Professor (opcional)"
        maxLength={80}
        defaultValue={state.values.professor}
        error={state.errors.professor}
      />
      <FieldError id="form-error" message={state.errors.form} />
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Criando…" : "Criar disciplina"}
        </Button>
      </div>
    </form>
  );
}

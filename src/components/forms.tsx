"use client";

import { useActionState, useState } from "react";
import { CircleAlert, Pencil } from "lucide-react";
import type { FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
type Values = Record<string, string>;
const EMPTY: FormState & { values: Values } = { errors: {}, values: {} };

// React 19 clears a form after its action runs. Keeping what was sent and
// passing it back as defaultValue makes an error keep the typed text.
function useFormAction(action: Action, onDone?: () => void) {
  return useActionState(async (prev: FormState & { values: Values }, form: FormData) => {
    const values: Values = {};
    form.forEach((value, key) => {
      if (typeof value === "string") values[key] = value;
    });
    const next = await action(prev, form);
    if (next.done) onDone?.();
    return { ...next, values };
  }, EMPTY);
}

// Form errors use terracotta ("a problem the user must act on"), always with
// icon and text; the field itself gets the terracotta border via aria-invalid
// (AGENTS.md, section 16).
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

function Field({
  name,
  label,
  error,
  hint,
  ...input
}: React.ComponentProps<typeof Input> & { name: string; label: string; error?: string; hint?: string }) {
  const errorId = `${name}-error`;
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FieldError id={errorId} message={error} />
    </div>
  );
}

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
        <Field
          name="startDate"
          label="Início"
          type="date"
          required
          defaultValue={state.values.startDate}
          error={state.errors.startDate}
        />
        <Field
          name="endDate"
          label="Fim"
          type="date"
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

// "Renomear" button + dialog. Deleting does not exist yet (AGENTS.md, section 8).
export function RenameDialog({
  action,
  currentName,
  what,
}: {
  action: Action;
  currentName: string;
  what: "semestre" | "disciplina";
}) {
  const [open, setOpen] = useState(false);
  // Close once the server confirms the new name.
  const [state, formAction, pending] = useFormAction(action, () => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Pencil />
        Renomear
      </DialogTrigger>
      <DialogContent>
        <form action={formAction} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Renomear {what}</DialogTitle>
            <DialogDescription>
              {what === "semestre"
                ? "Só o nome muda; datas, disciplinas e arquivos continuam iguais."
                : "Só o nome muda; os arquivos continuam na disciplina."}
            </DialogDescription>
          </DialogHeader>
          <Field
            name="name"
            label="Novo nome"
            defaultValue={state.values.name ?? currentName}
            required
            maxLength={what === "semestre" ? 40 : 80}
            error={state.errors.name}
          />
          <FieldError id="rename-form-error" message={state.errors.form} />
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

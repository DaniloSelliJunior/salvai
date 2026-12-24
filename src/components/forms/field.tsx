"use client";

// Building blocks shared by every form: the field, its error message and the
// hook that runs a Server Function and keeps what was typed.

import { useActionState } from "react";
import { CircleAlert } from "lucide-react";
import type { FormState } from "@/actions/form-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Action = (prev: FormState, form: FormData) => Promise<FormState>;
type Values = Record<string, string>;
const EMPTY: FormState & { values: Values } = { errors: {}, values: {} };

// React 19 clears a form after its action runs. Keeping what was sent and
// passing it back as defaultValue makes an error keep the typed text.
export function useFormAction(action: Action, onDone?: () => void) {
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
// (docs/especificacao.md, section 16).
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="flex items-center gap-1.5 text-sm text-destructive">
      <CircleAlert className="size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

export function Field({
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

// A choice from a short fixed list, sent with the form under `name` (Base UI
// renders a hidden input). Same label and error as Field.
export function SelectField({
  name,
  label,
  items,
  defaultValue,
  error,
  onValueChange,
}: {
  name: string;
  label: string;
  items: { value: string; label: string }[];
  defaultValue?: string;
  error?: string;
  onValueChange?: (value: string) => void;
}) {
  const errorId = `${name}-error`;
  return (
    <div className="grid grid-cols-1 gap-2">
      <Label htmlFor={name}>{label}</Label>
      {/* Uncontrolled, so a new default (what was typed, after the server
          refused the form) needs a new Select: the key remounts it. */}
      <Select
        key={defaultValue}
        name={name}
        items={items}
        defaultValue={defaultValue}
        onValueChange={(value) => onValueChange?.(value ?? "")}
      >
        <SelectTrigger
          id={name}
          className="w-full"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

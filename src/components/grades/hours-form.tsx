"use client";

import { useId, useState, useTransition } from "react";
import { FieldError } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// A small field for whole hours inside a lesson row. `onSave` answers with
// the problem, or nothing when it saved (the row then closes the form).
export function HoursForm({
  label,
  hint,
  initial,
  read,
  onSave,
  onCancel,
  children,
}: {
  label: string;
  hint: string;
  initial: string;
  read: (text: string) => { ok: true; hours: number | null } | { ok: false; message: string };
  onSave: (hours: number | null) => Promise<string | undefined>;
  onCancel: () => void;
  children?: (save: (hours: number | null) => void, pending: boolean) => React.ReactNode;
}) {
  const id = useId();
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const save = (hours: number | null) => {
    if (pending) return;
    setError(undefined);
    startTransition(async () => {
      const problem = await onSave(hours);
      setError(problem);
    });
  };

  return (
    <form
      className="grid gap-2 rounded-[14px] bg-muted p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const reading = read(text);
        if (reading.ok) save(reading.hours);
        else setError(reading.message);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
      }}
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={id}
          autoFocus
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : `${id}-hint`}
          className="w-20 text-center tabular-nums"
          onChange={(event) => {
            setText(event.currentTarget.value);
            setError(undefined);
          }}
        />
        <Button type="submit" variant="outline" className="px-3" aria-disabled={pending || undefined}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
        {children?.(save, pending)}
        <Button variant="outline" className="px-3" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      {!error && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-error`} message={error} />
    </form>
  );
}

"use client";

import { useRef, useState } from "react";
import { CalendarDays } from "lucide-react";
import { FieldError } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dateFieldValue, dateTextProblem, isoToBrText, maskDateText } from "@/lib/date-text";

// Date typed as "dd/mm/aaaa" (the slashes come by themselves), sent as
// "AAAA-MM-DD". Replaces <input type="date">: in some browsers the native
// field does not let the student type two digits in the day and the month.
//
// - The visible text field has no name; a hidden input carries the value the
//   form sends (dateFieldValue in lib/date-text.ts).
// - `defaultValue` takes the ISO date or, after the server refused the form,
//   the text that was typed.
// - The calendar button (`picker`) opens the browser's own date picker
//   through a hidden <input type="date">, limited by `min` and `max`.
// - Leaving the field checks the text (dateTextProblem) and shows the same
//   message the server would; typing again clears it. The server still checks.
export function DateField({
  name,
  label,
  defaultValue = "",
  error,
  hint,
  required,
  min,
  max,
  picker = true,
  onValueChange,
}: {
  name: string;
  label: string;
  defaultValue?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  min?: string;
  max?: string;
  picker?: boolean;
  // What the form would send now, for a dialog that shows a preview.
  onValueChange?: (value: string) => void;
}) {
  const [text, setText] = useState(() => isoToBrText(defaultValue));
  const [problem, setProblem] = useState<string>();
  const shownError = error ?? problem;
  const native = useRef<HTMLInputElement>(null);
  const value = dateFieldValue(text);
  const errorId = `${name}-error`;
  const hintId = `${name}-hint`;

  function change(next: string) {
    setText(next);
    setProblem(undefined);
    onValueChange?.(dateFieldValue(next));
  }

  function openPicker() {
    const input = native.current;
    if (!input) return;
    input.value = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
    try {
      input.showPicker();
    } catch {
      // Without showPicker (old browsers), typing still works.
    }
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <div className="relative">
        <Input
          id={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="dd/mm/aaaa"
          maxLength={10}
          required={required}
          value={text}
          onChange={(event) => change(maskDateText(event.currentTarget.value))}
          onBlur={() => setProblem(dateTextProblem(text, min, max))}
          aria-invalid={shownError ? true : undefined}
          aria-describedby={shownError ? errorId : hint ? hintId : undefined}
          className={picker ? "pr-12 tabular-nums" : "tabular-nums"}
        />
        {picker && (
          <>
            <button
              type="button"
              onClick={openPicker}
              title="Escolher no calendário"
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <CalendarDays className="size-[18px]" aria-hidden />
              <span className="sr-only">Escolher {label.toLowerCase()} no calendário</span>
            </button>
            {/* Only feeds the native picker; never sent (no name). */}
            <input
              ref={native}
              type="date"
              tabIndex={-1}
              aria-hidden
              min={min}
              max={max}
              className="pointer-events-none absolute right-0 bottom-0 size-px opacity-0"
              onChange={(event) => {
                if (event.currentTarget.value) change(isoToBrText(event.currentTarget.value));
              }}
            />
          </>
        )}
      </div>
      <input type="hidden" name={name} value={value} />
      {hint && !shownError && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      <FieldError id={errorId} message={shownError} />
    </div>
  );
}

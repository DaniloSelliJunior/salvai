"use client";

import { useState, useTransition } from "react";
import { setGradeAction } from "@/actions/grades";
import { FieldError } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import type { RowAssessment } from "@/domain/grading/grades-view";
import { gradeInputText, parseGradeText } from "@/domain/grading/grade-text";

// The grade of one assessment, edited in its own row: saves on leaving the
// field or on Enter, and only when it changed. The rule for what is a valid
// grade is the server's (parseGradeText), run here first for a quick answer.
export function GradeField({ assessment, name }: { assessment: RowAssessment; name: string }) {
  const { id, gradeInput, max } = assessment;
  const [text, setText] = useState(gradeInput);
  // The last text saved or being saved: Enter and then leaving the field
  // must not save twice.
  const [sent, setSent] = useState(gradeInput);
  const [known, setKnown] = useState(gradeInput);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  // The page came back from the server with another value ("7.50" -> "7,5"):
  // follow it, unless the student is already typing something else.
  if (known !== gradeInput) {
    setKnown(gradeInput);
    if (text === sent) setText(gradeInput);
    setSent(gradeInput);
  }

  function save() {
    if (text.trim() === sent.trim()) return setError(undefined);
    const reading = parseGradeText(text, max);
    if (!reading.ok) return setError(reading.message);
    setError(undefined);
    setSent(text);
    startTransition(async () => {
      const problem = await setGradeAction(id, text).then(
        (result) => (result.done ? undefined : (result.errors.grade ?? result.errors.form ?? "Não foi possível salvar.")),
        () => "Não foi possível salvar. Tente de novo.",
      );
      setError(problem);
      setSaved(problem === undefined);
      // Not saved: leaving the field again tries once more.
      if (problem !== undefined) setSent(gradeInput);
    });
  }

  const errorId = `grade-error-${id}`;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Nota de ${name}, de 0 a ${gradeInputText(max)}`}
          inputMode="decimal"
          autoComplete="off"
          maxLength={40}
          placeholder="sem nota"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-busy={pending || undefined}
          className="w-28 text-center tabular-nums"
          onChange={(event) => {
            setText(event.currentTarget.value);
            setSaved(false);
            setError(undefined);
          }}
          onBlur={save}
          onKeyDown={(event) => {
            if (event.key === "Enter") save();
          }}
        />
        {max !== 10 && <span className="text-sm text-muted-foreground">de {gradeInputText(max)}</span>}
      </div>
      <FieldError id={errorId} message={error} />
      <span role="status" className="sr-only">
        {pending ? "Salvando a nota…" : saved ? "Nota salva." : ""}
      </span>
    </div>
  );
}

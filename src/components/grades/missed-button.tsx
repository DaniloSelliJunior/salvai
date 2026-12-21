"use client";

import { useState, useTransition } from "react";
import { Undo2, UserX } from "lucide-react";
import { setMissedAction } from "@/actions/grades";
import { FieldError } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

// "Prova perdida" (the substitute may take its place): discreet, in the row
// of a regular exam. Marking takes the grade field away; undoing brings it
// back with the grade it had.
export function MissedButton({ assessmentId, name, missed }: { assessmentId: string; name: string; missed: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <div className="grid gap-1">
      <Button
        variant="outline"
        className="px-3 font-sans text-sm font-semibold"
        disabled={pending}
        aria-label={missed ? `Desfazer: prova perdida em ${name}` : `Marcar prova perdida: ${name}`}
        onClick={() =>
          startTransition(async () => {
            const problem = await setMissedAction(assessmentId, !missed).then(
              (result) => (result.done ? undefined : (result.errors.form ?? "Não foi possível salvar.")),
              () => "Não foi possível salvar. Tente de novo.",
            );
            setError(problem);
          })
        }
      >
        {missed ? <Undo2 aria-hidden /> : <UserX aria-hidden />}
        {missed ? "Desfazer" : "Marcar prova perdida"}
      </Button>
      <FieldError id={`missed-error-${assessmentId}`} message={error} />
    </div>
  );
}

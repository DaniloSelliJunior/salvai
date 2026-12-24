"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { FormState } from "@/actions/form-state";
import { FieldError } from "@/components/forms/field";
import { LOST_MARKS_TITLE, LostMarksButtons, LostMarksMessage } from "@/components/forms/lost-marks";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

// Trash icon in a list row and a confirmation that names what goes away.
// Neutral colors: terracotta is only for "a problem the user must act on"
// (docs/especificacao.md, section 16), and removing is a choice, not a problem. The
// exception is `destructive`.
export function DeleteButton({
  action,
  what,
  name = what,
  description,
  warning,
  destructive = false,
}: {
  // Called again with `true` after the student accepts losing marks.
  action: (confirmLostMarks: boolean) => Promise<FormState>;
  what: string; // in the question: "Remover avaliação?"
  name?: string; // in the button, which one: "Remover P1"
  description: string;
  warning?: string; // what the student typed that goes away too
  destructive?: boolean; // removing erases what the student typed
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [lostMarks, setLostMarks] = useState<string>(); // the server's question
  const [pending, startTransition] = useTransition();

  function remove(confirmLostMarks: boolean) {
    startTransition(async () => {
      const result = await action(confirmLostMarks);
      setLostMarks(result.needsConfirmation ? result.errors.form : undefined);
      if (result.done) setOpen(false);
      else if (!result.needsConfirmation) setError(result.errors.form ?? "Não foi possível remover.");
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(undefined);
        if (next) setLostMarks(undefined);
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="ghost" className="size-11 shrink-0 p-0 text-muted-foreground" title={`Remover ${name}`} />}
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Remover {name}</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{lostMarks ? LOST_MARKS_TITLE : `Remover ${what}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {lostMarks ? (
              <LostMarksMessage message={lostMarks} />
            ) : (
              <span className="grid min-w-0 gap-3">
                <span className="min-w-0 break-words">{description}</span>
                {warning && (
                  <strong className="justify-self-center font-semibold sm:justify-self-start">
                    <LostMarksMessage message={warning} />
                  </strong>
                )}
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError id="delete-error" message={error} />
        <AlertDialogFooter>
          {lostMarks ? (
            <LostMarksButtons pending={pending} onCancel={() => setOpen(false)} onConfirm={() => remove(true)} />
          ) : (
            <>
              <AlertDialogCancel>Manter</AlertDialogCancel>
              <AlertDialogAction variant={destructive ? "destructive" : "outline"} disabled={pending} onClick={() => remove(false)}>
                <Trash2 aria-hidden />
                {pending ? "Removendo…" : "Remover"}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

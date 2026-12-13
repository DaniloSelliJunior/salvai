"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import type { FormState } from "@/actions/form-state";
import { FieldError } from "@/components/forms/field";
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
// (AGENTS.md, section 16), and removing is a choice, not a problem.
export function DeleteButton({
  action,
  what,
  description,
}: {
  action: () => Promise<FormState>;
  what: string;
  description: string;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const result = await action();
      if (result.done) setOpen(false);
      else setError(result.errors.form ?? "Não foi possível remover.");
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(undefined);
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="ghost" className="size-11 shrink-0 p-0 text-muted-foreground" title={`Remover ${what}`} />}
      >
        <Trash2 aria-hidden />
        <span className="sr-only">Remover {what}</span>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remover {what}?</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError id="delete-error" message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Manter</AlertDialogCancel>
          <AlertDialogAction variant="outline" disabled={pending} onClick={remove}>
            <Trash2 aria-hidden />
            {pending ? "Removendo…" : "Remover"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

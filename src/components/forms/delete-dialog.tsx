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
} from "@/components/ui/alert-dialog";

// The question before deleting a file, a course or a term: what goes away
// and what stays, one sentence per line, and the terracotta button. The
// screen that opens it owns `open`. "Manter" comes first, so it has the focus.
export function DeleteDialog({
  open,
  onOpenChange,
  title,
  lines,
  confirm,
  action,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  lines: string[];
  confirm: string;
  action: () => Promise<FormState>;
  finalFocus?: React.ComponentProps<typeof AlertDialogContent>["finalFocus"];
}) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function change(next: boolean) {
    setError(undefined);
    onOpenChange(next);
  }

  function remove() {
    if (pending) return;
    startTransition(async () => {
      const result = await action();
      // A course or a term redirects instead of answering.
      if (result?.done) change(false);
      else setError(result?.errors.form ?? "Não foi possível apagar.");
    });
  }

  return (
    <AlertDialog open={open} onOpenChange={change}>
      <AlertDialogContent finalFocus={finalFocus} className="max-h-[calc(100dvh-2rem)] grid-cols-1 overflow-y-auto">
        <AlertDialogHeader className="grid-cols-1">
          <AlertDialogTitle className="max-w-full wrap-anywhere">{title}</AlertDialogTitle>
          <AlertDialogDescription render={<div />} className="grid min-w-0 gap-2">
            {lines.map((line) => (
              <p key={line} className="wrap-anywhere">
                {line}
              </p>
            ))}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FieldError id="delete-dialog-error" message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel>Manter</AlertDialogCancel>
          <AlertDialogAction variant="destructive" aria-disabled={pending || undefined} onClick={remove}>
            <Trash2 aria-hidden />
            {pending ? "Apagando…" : confirm}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

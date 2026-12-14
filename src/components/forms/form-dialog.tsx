"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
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
import { FieldError, useFormAction, type Action } from "@/components/forms/field";
import type { FormState } from "@/actions/form-state";

type State = FormState & { values: Record<string, string> };

// A dialog with a form that runs a Server Function. Closes when the server
// accepts; reopening starts over. Two kinds of button open it:
// - "add": neutral "Adicionar ..." with text (the yellow one is "Enviar arquivo");
// - "edit": pencil icon in a list row, with `initial` filling the form.
export function FormDialog({
  action,
  mode = "add",
  trigger,
  triggerIcon,
  initial = {},
  title,
  description,
  submit,
  children,
}: {
  action: Action;
  mode?: "add" | "edit";
  trigger: string;
  triggerIcon?: React.ReactNode; // "add" only; a plus sign by default
  initial?: Record<string, string>;
  title: string;
  description: string;
  submit: { label: string; pending: string; disabled?: boolean };
  children: (state: State) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // A new key on every opening drops the values of the last form.
  const [round, setRound] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setRound((r) => r + 1);
      }}
    >
      {mode === "add" ? (
        <DialogTrigger render={<Button variant="outline" />}>
          {triggerIcon ?? <Plus />}
          {trigger}
        </DialogTrigger>
      ) : (
        <DialogTrigger
          render={<Button variant="ghost" className="size-11 shrink-0 p-0 text-muted-foreground" title={trigger} />}
        >
          <Pencil aria-hidden />
          <span className="sr-only">{trigger}</span>
        </DialogTrigger>
      )}
      <DialogContent>
        <DialogForm
          key={round}
          action={action}
          initial={initial}
          onDone={() => setOpen(false)}
          title={title}
          description={description}
          submit={submit}
        >
          {children}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({
  action,
  initial,
  onDone,
  title,
  description,
  submit,
  children,
}: {
  action: Action;
  initial: Record<string, string>;
  onDone: () => void;
  title: string;
  description: string;
  submit: { label: string; pending: string; disabled?: boolean };
  children: (state: State) => React.ReactNode;
}) {
  const [sent, formAction, pending] = useFormAction(action, onDone);
  // Before the first send, the fields show `initial`; after a refused send,
  // what was typed.
  const state = Object.keys(sent.values).length > 0 ? sent : { ...sent, values: initial };
  return (
    <form action={formAction} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children(state)}
      <FieldError id="dialog-form-error" message={state.errors.form} />
      <DialogFooter>
        <Button type="submit" disabled={pending || submit.disabled} className="w-full sm:w-auto">
          {pending ? submit.pending : submit.label}
        </Button>
      </DialogFooter>
    </form>
  );
}

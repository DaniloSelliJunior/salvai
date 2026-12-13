"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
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

// "Adicionar ..." button (neutral: the yellow one is "Enviar arquivo") and a
// dialog with a form that runs a Server Function. Closes when the server
// accepts; reopening starts an empty form.
export function FormDialog({
  action,
  trigger,
  title,
  description,
  submit,
  children,
}: {
  action: Action;
  trigger: string;
  title: string;
  description: string;
  submit: { label: string; pending: string };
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
      <DialogTrigger render={<Button variant="outline" />}>
        <Plus />
        {trigger}
      </DialogTrigger>
      <DialogContent>
        <DialogForm key={round} action={action} onDone={() => setOpen(false)} title={title} description={description} submit={submit}>
          {children}
        </DialogForm>
      </DialogContent>
    </Dialog>
  );
}

function DialogForm({
  action,
  onDone,
  title,
  description,
  submit,
  children,
}: {
  action: Action;
  onDone: () => void;
  title: string;
  description: string;
  submit: { label: string; pending: string };
  children: (state: State) => React.ReactNode;
}) {
  const [state, formAction, pending] = useFormAction(action, onDone);
  return (
    <form action={formAction} className="grid gap-5">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children(state)}
      <FieldError id="dialog-form-error" message={state.errors.form} />
      <DialogFooter>
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? submit.pending : submit.label}
        </Button>
      </DialogFooter>
    </form>
  );
}

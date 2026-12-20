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
// `blocked` says why the form cannot be sent yet: the button stays focusable
// (aria-disabled) with that sentence next to it.
type Submit = { label: string; pending: string; disabled?: boolean; blocked?: string };

// A dialog with a form that runs a Server Function. Closes when the server
// accepts; reopening starts over. Two kinds of button open it:
// - "add": neutral "Adicionar ..." with text (the yellow one is "Enviar arquivo");
// - "edit": icon in a list row (a pencil by default), with `initial` filling the form.
export function FormDialog({
  action,
  mode = "add",
  trigger,
  triggerIcon,
  initial = {},
  title,
  description,
  submit,
  onOpen,
  children,
}: {
  action: Action;
  mode?: "add" | "edit";
  trigger: string;
  triggerIcon?: React.ReactNode; // a plus sign for "add", a pencil for "edit" by default
  initial?: Record<string, string>;
  title: string;
  description: string;
  submit: Submit;
  onOpen?: () => void; // each opening starts over: the caller resets its own state here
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
        if (!next) return;
        setRound((r) => r + 1);
        onOpen?.();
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
          {triggerIcon ?? <Pencil aria-hidden />}
          <span className="sr-only">{trigger}</span>
        </DialogTrigger>
      )}
      {/* Scrolls inside when the form is taller than a small phone. */}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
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
  submit: Submit;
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
        {submit.blocked && (
          <p id="dialog-form-blocked" className="self-center text-sm text-muted-foreground sm:mr-auto">
            {submit.blocked}
          </p>
        )}
        <Button
          type="submit"
          disabled={pending || submit.disabled}
          aria-disabled={submit.blocked ? true : undefined}
          aria-describedby={submit.blocked ? "dialog-form-blocked" : undefined}
          // Enter in a field also clicks this button, so this stops both.
          onClick={(event) => {
            if (submit.blocked) event.preventDefault();
          }}
          className="w-full aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:w-auto"
        >
          {pending ? submit.pending : submit.label}
        </Button>
      </DialogFooter>
    </form>
  );
}

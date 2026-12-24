"use client";

import { startTransition, useRef, useState } from "react";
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
import { LOST_MARKS_TITLE, LostMarksButtons, LostMarksMessage } from "@/components/forms/lost-marks";
import type { FormState } from "@/actions/form-state";

type State = FormState & { values: Record<string, string> };
// `blocked` says why the form cannot be sent yet: the button stays focusable
// (aria-disabled) with that sentence next to it.
type Submit = { label: string; pending: string; disabled?: boolean; blocked?: string };

// A dialog with a form that runs a Server Function. Closes when the server
// accepts; reopening starts over. Two kinds of button open it:
// - "add": neutral "Adicionar ..." with text (the yellow one is "Enviar arquivo");
// - "edit": icon in a list row (a pencil by default), with `initial` filling the form.
// With `control`, no button: something else (a menu) opens it, and `finalFocus` gets the focus back.
export function FormDialog({
  action,
  mode = "add",
  trigger = "",
  triggerIcon,
  control,
  finalFocus,
  initial = {},
  title,
  description,
  submit,
  corner,
  onOpen,
  children,
}: {
  action: Action;
  mode?: "add" | "edit";
  trigger?: string; // the text of the button; for "edit", its name, with which row it is. Not used with `control`
  triggerIcon?: React.ReactNode; // a plus sign for "add", a pencil for "edit" by default
  control?: { open: boolean; onOpenChange: (open: boolean) => void };
  finalFocus?: React.ComponentProps<typeof DialogContent>["finalFocus"];
  initial?: Record<string, string>;
  title: string;
  description: string;
  submit: Submit;
  corner?: React.ReactNode; // another button, at the left of the footer (below, on a phone)
  onOpen?: () => void; // each opening starts over: the caller resets its own state here
  children: (state: State) => React.ReactNode;
}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = control?.open ?? ownOpen;
  const setOpen = control?.onOpenChange ?? setOwnOpen;
  // A new key on every opening drops the values of the last form.
  const [round, setRound] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setRound((r) => r + 1);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) onOpen?.();
      }}
    >
      {control ? null : mode === "add" ? (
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
      <DialogContent finalFocus={finalFocus} className="grid-cols-1 max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogForm
          key={round}
          action={action}
          initial={initial}
          onDone={() => setOpen(false)}
          title={title}
          description={description}
          submit={submit}
          corner={corner}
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
  corner,
  children,
}: {
  action: Action;
  initial: Record<string, string>;
  onDone: () => void;
  title: string;
  description: string;
  submit: Submit;
  corner: React.ReactNode;
  children: (state: State) => React.ReactNode;
}) {
  // The form as it was sent, to send it again once the student confirms: the
  // values alone would lose a repeated field (the national holidays).
  const lastForm = useRef<FormData>(null);
  const [sent, formAction, pending] = useFormAction((prev, form) => {
    lastForm.current = form;
    return action(prev, form);
  }, onDone);
  // Before the first send, the fields show `initial`; after a refused send,
  // what was typed.
  const state = Object.keys(sent.values).length > 0 ? sent : { ...sent, values: initial };

  if (sent.needsConfirmation) {
    const confirm = () => {
      const form = new FormData();
      lastForm.current?.forEach((value, key) => form.append(key, value));
      form.set("confirmLostMarks", "true");
      startTransition(() => formAction(form));
    };
    return (
      <div className="grid grid-cols-1 gap-5">
        <DialogHeader>
          <DialogTitle>{sent.question?.title ?? LOST_MARKS_TITLE}</DialogTitle>
          <DialogDescription>
            <LostMarksMessage message={sent.errors.form} neutral={!!sent.question} />
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <LostMarksButtons
            pending={pending}
            onCancel={onDone}
            onConfirm={confirm}
            neutralLabel={sent.question?.confirm}
          />
        </DialogFooter>
      </div>
    );
  }

  return (
    <form action={formAction} className="grid grid-cols-1 gap-5">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children(state)}
      <FieldError id="dialog-form-error" message={state.errors.form} />
      <DialogFooter className={corner ? "sm:justify-between" : undefined}>
        {corner}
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

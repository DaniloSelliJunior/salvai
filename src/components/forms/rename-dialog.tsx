"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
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
import { Field, FieldError, useFormAction, type Action } from "@/components/forms/field";

// "Renomear" button + dialog. Deleting does not exist yet (AGENTS.md, section 8).
export function RenameDialog({
  action,
  currentName,
  what,
}: {
  action: Action;
  currentName: string;
  what: "semestre" | "disciplina";
}) {
  const [open, setOpen] = useState(false);
  // Close once the server confirms the new name.
  const [state, formAction, pending] = useFormAction(action, () => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Pencil />
        Renomear
      </DialogTrigger>
      <DialogContent>
        <form action={formAction} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Renomear {what}</DialogTitle>
            <DialogDescription>
              {what === "semestre"
                ? "Só o nome muda; datas, disciplinas e arquivos continuam iguais."
                : "Só o nome muda; os arquivos continuam na disciplina."}
            </DialogDescription>
          </DialogHeader>
          <Field
            name="name"
            label="Novo nome"
            defaultValue={state.values.name ?? currentName}
            required
            maxLength={what === "semestre" ? 40 : 80}
            error={state.errors.name}
          />
          <FieldError id="rename-form-error" message={state.errors.form} />
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

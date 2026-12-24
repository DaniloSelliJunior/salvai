"use client";

import { useRef, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import type { FormState } from "@/actions/form-state";
import { DeleteDialog } from "@/components/forms/delete-dialog";
import { FormDialog } from "@/components/forms/form-dialog";
import { Button } from "@/components/ui/button";

// The "Editar disciplina" and "Editar semestre" of a header: the button, the
// form and, in the corner of the form, the way to delete. Deleting is always
// a second dialog, which says what goes away; both give the focus back to
// the button.
export function EditDialog({
  label,
  remove,
  ...form
}: Omit<React.ComponentProps<typeof FormDialog>, "mode" | "trigger" | "triggerIcon" | "control" | "finalFocus" | "corner" | "title"> & {
  label: string; // of the button, and the title of the form
  // Missing when it cannot be deleted now.
  remove?: { label: string; title: string; lines: string[]; action: () => Promise<FormState> };
}) {
  const [opened, setOpened] = useState<"edit" | "delete" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // The form that closes for the question must not take the focus from it.
  const asking = useRef(false);
  const open = (which: "edit" | "delete" | null) => {
    asking.current = which === "delete";
    setOpened(which);
  };

  return (
    <>
      <Button ref={trigger} variant="outline" aria-haspopup="dialog" onClick={() => open("edit")}>
        <Pencil aria-hidden />
        {label}
      </Button>
      <FormDialog
        {...form}
        title={label}
        control={{ open: opened === "edit", onOpenChange: (next) => open(next ? "edit" : null) }}
        finalFocus={() => (asking.current ? false : trigger.current)}
        corner={
          remove && (
            <Button type="button" variant="outline" onClick={() => open("delete")}>
              <Trash2 aria-hidden />
              {remove.label}
            </Button>
          )
        }
      />
      {remove && (
        <DeleteDialog
          open={opened === "delete"}
          onOpenChange={(next) => open(next ? "delete" : null)}
          finalFocus={trigger}
          title={remove.title}
          lines={remove.lines}
          confirm={remove.label}
          action={remove.action}
        />
      )}
    </>
  );
}

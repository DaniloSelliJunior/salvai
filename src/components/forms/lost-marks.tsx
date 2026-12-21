"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

// The second step of a dialog whose change would erase attendance marks
// or corrected hours (AGENTS.md, section 9): the server changed nothing and
// said how many. The same dialog then shows this title, true for both cases,
// the server's sentence and two buttons.
export const LOST_MARKS_TITLE = "Apagar registros de aulas?";

export function LostMarksMessage({ message }: { message?: string }) {
  return (
    <span className="flex items-start gap-2 text-foreground">
      <TriangleAlert className="mt-0.5 size-[18px] shrink-0 text-destructive" aria-hidden />
      {message}
    </span>
  );
}

// "Cancelar" has the focus, so Enter never erases anything by accident.
export function LostMarksButtons({
  pending,
  onCancel,
  onConfirm,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <Button type="button" variant="outline" autoFocus onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>
        <Trash2 aria-hidden />
        {pending ? "Apagando…" : "Apagar e continuar"}
      </Button>
    </>
  );
}

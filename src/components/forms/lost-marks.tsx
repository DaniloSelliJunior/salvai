"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The second step of a dialog whose change would erase attendance marks
// or corrected hours (docs/especificacao.md, section 9): the server changed nothing and
// said how many. The same dialog then shows this title, true for both cases,
// the server's sentence and two buttons.
export const LOST_MARKS_TITLE = "Apagar registros de aulas?";

export function LostMarksMessage({ message, neutral = false }: { message?: string; neutral?: boolean }) {
  return (
    <span className="flex items-start gap-2 text-foreground">
      <TriangleAlert className={cn("mt-0.5 size-[18px] shrink-0", neutral ? "text-muted-foreground" : "text-destructive")} aria-hidden />
      {message}
    </span>
  );
}

// "Cancelar" has the focus, so Enter never erases anything by accident.
export function LostMarksButtons({
  pending,
  onCancel,
  onConfirm,
  neutralLabel,
}: {
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  neutralLabel?: string; // nothing typed is erased: not a destructive button
}) {
  return (
    <>
      <Button type="button" variant="outline" autoFocus onClick={onCancel}>
        Cancelar
      </Button>
      {neutralLabel ? (
        <Button type="button" disabled={pending} onClick={onConfirm}>
          {pending ? "Salvando…" : neutralLabel}
        </Button>
      ) : (
        <Button type="button" variant="destructive" disabled={pending} onClick={onConfirm}>
          <Trash2 aria-hidden />
          {pending ? "Apagando…" : "Apagar e continuar"}
        </Button>
      )}
    </>
  );
}

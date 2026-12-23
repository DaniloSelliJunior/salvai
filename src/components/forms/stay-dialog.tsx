"use client";

import { useRef } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// A question before something the student may not want: the main button, the
// one with the focus, stays on the screen, and Escape does the same.
export function StayDialog({
  open,
  title,
  description,
  stay,
  go,
  onStay,
  onGo,
  finalFocus,
}: {
  open: boolean;
  title: string;
  description?: string;
  stay: string;
  go: string;
  onStay: (byButton: boolean) => void;
  onGo: () => void;
  finalFocus?: React.ComponentProps<typeof AlertDialogContent>["finalFocus"];
}) {
  const main = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onStay(false)}>
      <AlertDialogContent initialFocus={main} finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription className="min-w-0 max-w-full break-words">{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction variant="outline" onClick={onGo}>
            {go}
          </AlertDialogAction>
          <AlertDialogAction ref={main} onClick={() => onStay(true)}>
            {stay}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

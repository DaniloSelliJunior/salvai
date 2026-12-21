"use client";

import { useEffect, useRef } from "react";
import { TriangleAlert, Undo2 } from "lucide-react";
import { NOTICE } from "@/components/grades/rule-source";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// On top of the form while it shows a proposal; takes the focus when it
// appears. `notes` is what the AI wrote: plain text.
export function ProposalNotice({ notes, onUndo }: { notes: string | null; onUndo: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <div
      ref={box}
      role="status"
      tabIndex={-1}
      className={cn(NOTICE, "outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:flex-wrap sm:items-center")}
    >
      <TriangleAlert aria-hidden />
      <div className="grid min-w-56 flex-1 gap-1 break-words">
        <p>
          <strong>Proposta da IA. Nada foi salvo.</strong> Confira cada campo marcado com &ldquo;Confira&rdquo; e ajuste o que
          precisar. A regra só vale quando você tocar em &ldquo;Salvar regra&rdquo;.
        </p>
        {notes && <p>A IA disse: {notes}</p>}
      </div>
      <Button variant="outline" className="max-sm:w-full" onClick={onUndo}>
        <Undo2 aria-hidden />
        Voltar ao que estava antes
      </Button>
    </div>
  );
}

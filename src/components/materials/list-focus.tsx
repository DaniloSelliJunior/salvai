"use client";

import { useEffect, useRef } from "react";

// A file that is deleted or moved takes its "⋯" with it, and a button such as
// "Cancelar leitura" leaves once it did its job: the focus would fall to the
// top of the page. This keeps it on the list.
export function ListFocus({ count, children }: { count: number; children: React.ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const before = useRef(count);
  // A form of the list was sent, or a file left, and nothing was focused since.
  const lost = useRef(false);
  useEffect(() => {
    if (count < before.current) lost.current = true;
    before.current = count;
    if (!lost.current) return;
    // After the closing dialog has tried to give the focus back to the "⋯".
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body) return;
      lost.current = false;
      list.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }); // every render: the list that comes back from the server may have as many files
  return (
    <div
      ref={list}
      role="group"
      aria-label="Arquivos"
      tabIndex={-1}
      onSubmit={() => (lost.current = true)}
      onFocus={() => (lost.current = false)}
      className="grid grid-cols-1 gap-4 outline-none"
    >
      {children}
    </div>
  );
}

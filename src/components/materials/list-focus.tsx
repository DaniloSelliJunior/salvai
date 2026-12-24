"use client";

import { useEffect, useRef } from "react";

// A file that is deleted or moved takes its "⋯" with it, and the focus would
// fall to the top of the page. This keeps it on the list.
export function ListFocus({ count, children }: { count: number; children: React.ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const before = useRef(count);
  useEffect(() => {
    const fewer = count < before.current;
    before.current = count;
    if (!fewer) return;
    // After the closing dialog has tried to give the focus back to the "⋯".
    const timer = setTimeout(() => {
      if (document.activeElement === document.body) list.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [count]);
  return (
    <div ref={list} role="group" aria-label="Arquivos" tabIndex={-1} className="grid grid-cols-1 gap-4 outline-none">
      {children}
    </div>
  );
}

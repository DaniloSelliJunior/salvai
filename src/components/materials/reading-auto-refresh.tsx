"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export const READING_REFRESH_MS = 3_000;

// While a reading is in the queue or running, asks the server for the page
// again every few seconds, so "Na fila" turns into "Lendo" and then into
// "Para revisar" or "Falhou" without reloading. Stops as soon as no reading
// is active, and skips the refresh while the tab is hidden.
export function ReadingAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, READING_REFRESH_MS);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}

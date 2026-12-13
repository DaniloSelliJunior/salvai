"use client";

import { useEffect } from "react";

// Opens the calendar at the current week instead of at the term start.
// Instant jump: no animation to turn off for reduced motion.
export function ScrollToCurrentWeek({ targetId }: { targetId: string }) {
  useEffect(() => {
    document.getElementById(targetId)?.scrollIntoView({ block: "start" });
  }, [targetId]);
  return null;
}

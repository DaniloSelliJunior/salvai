// Where today falls inside a term, for the progress card on the term page.
// Dates are "YYYY-MM-DD"; the math uses UTC midnights so daylight saving
// never makes a day 23 or 25 hours long.

export type TermProgress =
  | { status: "before"; daysUntilStart: number; totalWeeks: number }
  | { status: "during"; week: number; totalWeeks: number; percent: number; daysLeft: number }
  | { status: "after"; totalWeeks: number };

const DAY_MS = 24 * 60 * 60 * 1000;

function dayNumber(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

export function termProgress(startDate: string, endDate: string, today: string): TermProgress {
  const start = dayNumber(startDate);
  const end = dayNumber(endDate);
  const now = dayNumber(today);
  const totalDays = end - start + 1; // both ends count
  const totalWeeks = Math.ceil(totalDays / 7);

  if (now < start) return { status: "before", daysUntilStart: start - now, totalWeeks };
  if (now > end) return { status: "after", totalWeeks };

  const elapsed = now - start + 1; // the first day is day 1
  return {
    status: "during",
    week: Math.ceil(elapsed / 7),
    totalWeeks,
    percent: Math.round((elapsed / totalDays) * 100),
    daysLeft: end - now,
  };
}

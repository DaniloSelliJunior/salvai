import { isoWeekday, toDayNumber } from "@/domain/calendar-date";
import { weekdayName } from "@/domain/slot-conflict";

// Display helpers for pt-BR. Calendar dates are "YYYY-MM-DD" strings and are
// formatted by splitting, never through Date, so the time zone cannot move
// them to the day before.

export function formatIsoDate(iso: string): string {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

// "10/08", for week ranges where the year is clear.
export function formatDayMonth(iso: string): string {
  const [, month, day] = iso.split("-");
  return `${day}/${month}`;
}

// "segunda, 07/09/2026"
export function formatIsoDateWithWeekday(iso: string): string {
  return `${weekdayName(isoWeekday(toDayNumber(iso)))}, ${formatIsoDate(iso)}`;
}

// A fraction (0.3) as a percentage for display ("30%", "12,5%").
export function formatPercent(fraction: number): string {
  return `${(fraction * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function formatPeriod(startDate: string, endDate: string): string {
  return `${formatIsoDate(startDate)} a ${formatIsoDate(endDate)}`;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatInstant(date: Date): string {
  return dateTime.format(date);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

export function pluralize(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

// "Independência, 07/09": how a button says which holiday it is for (two may
// have the same name).
export const holidayName = ({ title, date }: { title: string; date: string }) => `${title}, ${formatDayMonth(date)}`;

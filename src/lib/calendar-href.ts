import type { CalendarView } from "@/domain/calendar-views";

// The Calendar keeps its view and date in the URL (?view=month&date=...), so
// reload and the back button work.
export function calendarHref(termId: string, view: CalendarView, date: string): string {
  const query = new URLSearchParams(view === "month" ? { view, date } : { date });
  return `/terms/${termId}/calendar?${query}`;
}

import { fromDayNumber, isoWeekday, toDayNumber } from "./calendar-date";
import type { TermPeriod } from "./generate-lessons";

// The term calendar as a list of weeks (stage 2, step 5): lessons, exams,
// assignments and holidays, Monday to Sunday, with the current week marked.

export type AgendaEntry =
  | { type: "holiday"; id: string; date: string; title: string }
  | {
      type: "event";
      id: string;
      date: string;
      kind: "exam" | "assignment" | "other";
      title: string;
      courseId: string | null;
      weight: number | null;
    }
  | {
      type: "lesson";
      id: string;
      date: string;
      startTime: string;
      endTime: string;
      courseId: string;
      location: string | null;
    };

export type AgendaDay = { date: string; weekday: number; entries: AgendaEntry[] };

export type AgendaWeek = {
  start: string; // Monday
  end: string; // Sunday
  isCurrent: boolean;
  // Only the days that have something, in order.
  days: AgendaDay[];
};

// Holiday first (it explains why a day has no class), then exams and
// assignments, then the lessons by time.
const RANK = { holiday: 0, event: 1, lesson: 2 } as const;

function compareEntries(a: AgendaEntry, b: AgendaEntry): number {
  if (a.type !== b.type) return RANK[a.type] - RANK[b.type];
  if (a.type === "lesson" && b.type === "lesson") {
    return a.startTime.localeCompare(b.startTime) || a.courseId.localeCompare(b.courseId);
  }
  return a.id.localeCompare(b.id);
}

const mondayOf = (day: number) => day - (isoWeekday(day) - 1);

// Every week from the one with the term start to the one with the term end,
// empty ones included, so the list shows the whole term. An entry outside
// the term (which the forms refuse) widens the range instead of vanishing.
export function groupByWeek(term: TermPeriod, entries: AgendaEntry[], today: string): AgendaWeek[] {
  const days = entries.map((entry) => toDayNumber(entry.date));
  const first = mondayOf(Math.min(toDayNumber(term.startDate), ...days));
  const last = mondayOf(Math.max(toDayNumber(term.endDate), ...days));
  const now = toDayNumber(today);

  const byDate = new Map<string, AgendaEntry[]>();
  for (const entry of entries) {
    const list = byDate.get(entry.date) ?? [];
    list.push(entry);
    byDate.set(entry.date, list);
  }

  const weeks: AgendaWeek[] = [];
  for (let monday = first; monday <= last; monday += 7) {
    const weekDays: AgendaDay[] = [];
    for (let day = monday; day < monday + 7; day++) {
      const date = fromDayNumber(day);
      const list = byDate.get(date);
      if (list) weekDays.push({ date, weekday: isoWeekday(day), entries: [...list].sort(compareEntries) });
    }
    weeks.push({
      start: fromDayNumber(monday),
      end: fromDayNumber(monday + 6),
      isCurrent: now >= monday && now <= monday + 6,
      days: weekDays,
    });
  }
  return weeks;
}

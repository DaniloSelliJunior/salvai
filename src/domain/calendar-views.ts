import { fromDayNumber, isRealDate, isoWeekday, toDayNumber } from "./calendar-date";
import { type GeneratedLesson, type ScheduleSlotInput, type TermPeriod, generateLessons } from "./generate-lessons";
import type { AgendaEntry } from "./week-agenda";

// The Calendar screen (docs/especificacao.md, section 7.5): a week as a table (days x
// class times) and a month as a grid. Pure: today comes as an argument, and
// dates are day counts, never Date (no time zone).

export type CalendarView = "week" | "month";

type Lesson = Extract<AgendaEntry, { type: "lesson" }>;
type CalendarEvent = Extract<AgendaEntry, { type: "event" }>;
type Holiday = Extract<AgendaEntry, { type: "holiday" }>;

const pad = (value: number) => String(value).padStart(2, "0");
const brDayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const mondayOf = (day: number) => day - (isoWeekday(day) - 1);
const inside = (date: string, term: TermPeriod) => date >= term.startDate && date <= term.endDate;

const MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

// ?view=month&date=AAAA-MM-DD. Anything else falls back: week view, and the
// day of today, or the nearest day of the term when today is outside it (the
// "Hoje" button still goes to today).
export function readCalendarQuery(
  query: { view?: string | string[]; date?: string | string[] },
  term: TermPeriod,
  today: string,
): { view: CalendarView; date: string } {
  const view = query.view === "month" ? "month" : "week";
  const date = typeof query.date === "string" && isRealDate(query.date) ? query.date : defaultDate(term, today);
  return { view, date };
}

function defaultDate(term: TermPeriod, today: string): string {
  if (today < term.startDate) return term.startDate;
  if (today > term.endDate) return term.endDate;
  return today;
}

// The lessons a holiday took away: the schedule generated without holidays,
// kept only on holiday dates. Shown crossed out, as "sem aula".
export function ghostLessons(
  term: TermPeriod,
  slots: readonly ScheduleSlotInput[],
  holidayDates: readonly string[],
): GeneratedLesson[] {
  const holidays = new Set(holidayDates);
  if (holidays.size === 0) return [];
  return generateLessons(term, slots, []).filter((lesson) => holidays.has(lesson.date));
}

type DayIndex = {
  lessons: Map<string, Lesson[]>;
  events: Map<string, CalendarEvent[]>;
  holidays: Map<string, Holiday>;
  ghosts: Map<string, GeneratedLesson[]>;
};

function indexByDay(entries: readonly AgendaEntry[], ghosts: readonly GeneratedLesson[]): DayIndex {
  const index: DayIndex = { lessons: new Map(), events: new Map(), holidays: new Map(), ghosts: new Map() };
  const push = <T>(map: Map<string, T[]>, date: string, value: T) => map.set(date, [...(map.get(date) ?? []), value]);
  for (const entry of entries) {
    if (entry.type === "lesson") push(index.lessons, entry.date, entry);
    else if (entry.type === "event") push(index.events, entry.date, entry);
    // Two holidays on one day (the forms avoid it): the first one names it.
    else if (!index.holidays.has(entry.date)) index.holidays.set(entry.date, entry);
  }
  for (const ghost of ghosts) push(index.ghosts, ghost.date, ghost);
  const byTime = (a: { startTime: string; courseId: string }, b: { startTime: string; courseId: string }) =>
    a.startTime.localeCompare(b.startTime) || a.courseId.localeCompare(b.courseId);
  for (const list of index.lessons.values()) list.sort(byTime);
  for (const list of index.ghosts.values()) list.sort(byTime);
  for (const list of index.events.values()) list.sort((a, b) => a.title.localeCompare(b.title, "pt-BR"));
  return index;
}

export type CalendarDay = {
  date: string;
  weekday: number; // ISO: 1 = Monday
  isToday: boolean;
  inTerm: boolean;
  holiday: { id: string; title: string } | null;
};

function dayInfo(date: string, term: TermPeriod, today: string, index: DayIndex): CalendarDay {
  const holiday = index.holidays.get(date);
  return {
    date,
    weekday: isoWeekday(toDayNumber(date)),
    isToday: date === today,
    inTerm: inside(date, term),
    holiday: holiday ? { id: holiday.id, title: holiday.title } : null,
  };
}

export type WeekCell = { date: string; lessons: Lesson[]; ghosts: GeneratedLesson[] };
export type TimeRow = { startTime: string; endTime: string; cells: WeekCell[] };

export type WeekView = {
  start: string; // Monday
  end: string; // Sunday
  label: string; // "19/04 a 25/04"
  isCurrent: boolean;
  previous: string; // a day of the previous week
  next: string;
  days: CalendarDay[]; // Monday to Friday, plus Saturday and Sunday when they have something
  events: { date: string; events: CalendarEvent[] }[] | null; // null when the week has none
  rows: TimeRow[];
};

export type CalendarInput = {
  term: TermPeriod;
  entries: readonly AgendaEntry[]; // listTermAgenda()
  ghosts: readonly GeneratedLesson[]; // ghostLessons()
  slots: readonly Pick<ScheduleSlotInput, "startTime" | "endTime">[]; // every slot of the term
  today: string;
  date: string; // any day of the week or month to show
};

export function buildWeekView(input: CalendarInput): WeekView {
  const { term, today } = input;
  const index = indexByDay(input.entries, input.ghosts);
  const monday = mondayOf(toDayNumber(input.date));
  const all = Array.from({ length: 7 }, (_, i) => fromDayNumber(monday + i));
  const hasContent = (date: string) =>
    index.lessons.has(date) || index.events.has(date) || index.holidays.has(date);
  const dates = all.filter((date, i) => i < 5 || hasContent(date));

  // The time rows are the distinct start-end pairs of the term schedule, so
  // the table keeps the same rows from one week to the next.
  const pairs = new Map<string, { startTime: string; endTime: string }>();
  for (const slot of input.slots) pairs.set(`${slot.startTime}|${slot.endTime}`, slot);
  const rows = [...pairs.values()]
    .sort((a, b) => a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime))
    .map((pair) => ({
      ...pair,
      cells: dates.map((date) => {
        const match = (l: { startTime: string; endTime: string }) =>
          l.startTime === pair.startTime && l.endTime === pair.endTime;
        return {
          date,
          lessons: (index.lessons.get(date) ?? []).filter(match),
          ghosts: (index.ghosts.get(date) ?? []).filter(match),
        };
      }),
    }));

  const hasEvents = dates.some((date) => index.events.has(date));
  const start = all[0];
  const end = all[6];
  return {
    start,
    end,
    label: `${brDayMonth(start)} a ${brDayMonth(end)}`,
    isCurrent: today >= start && today <= end,
    previous: fromDayNumber(monday - 7),
    next: fromDayNumber(monday + 7),
    days: dates.map((date) => dayInfo(date, term, today, index)),
    events: hasEvents ? dates.map((date) => ({ date, events: index.events.get(date) ?? [] })) : null,
    rows,
  };
}

export type MonthDay = CalendarDay & {
  inMonth: boolean;
  lessons: Lesson[];
  events: CalendarEvent[];
};

export type MonthView = {
  label: string; // "Abril de 2027"
  first: string; // day 1
  previous: string; // day 1 of the previous month
  next: string;
  weeks: MonthDay[][]; // Monday to Sunday
};

const firstOfMonth = (year: number, month: number) => {
  const shifted = year * 12 + (month - 1);
  return `${Math.floor(shifted / 12)}-${pad((shifted % 12) + 1)}-01`;
};

export function buildMonthView(input: Omit<CalendarInput, "slots">): MonthView {
  const { term, today } = input;
  const index = indexByDay(input.entries, input.ghosts);
  const year = Number(input.date.slice(0, 4));
  const month = Number(input.date.slice(5, 7));
  const first = firstOfMonth(year, month);
  const next = firstOfMonth(year, month + 1);
  const firstDay = toDayNumber(first);
  const lastDay = toDayNumber(next) - 1;
  const gridStart = mondayOf(firstDay);
  const gridEnd = mondayOf(lastDay) + 6;

  const weeks: MonthDay[][] = [];
  for (let monday = gridStart; monday <= gridEnd; monday += 7) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const date = fromDayNumber(monday + i);
        return {
          ...dayInfo(date, term, today, index),
          inMonth: date.slice(0, 7) === first.slice(0, 7),
          lessons: index.lessons.get(date) ?? [],
          events: index.events.get(date) ?? [],
        };
      }),
    );
  }
  return {
    label: `${MONTHS[month - 1]} de ${year}`,
    first,
    previous: firstOfMonth(year, month - 1),
    next,
    weeks,
  };
}

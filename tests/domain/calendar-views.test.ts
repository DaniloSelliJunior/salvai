import { describe, expect, it } from "vitest";
import {
  buildMonthView,
  buildWeekView,
  ghostLessons,
  readCalendarQuery,
} from "@/domain/calendar-views";
import { generateLessons } from "@/domain/generate-lessons";
import type { AgendaEntry } from "@/domain/week-agenda";

// Term 2027/1 of the approved prototype: Friday 05/03 to Friday 04/06.
const term = { startDate: "2027-03-05", endDate: "2027-06-04" };
const slot = (id: string, courseId: string, weekday: number, startTime: string, endTime: string) => ({
  id,
  courseId,
  weekday,
  startTime,
  endTime,
  location: `Sala ${id}`,
  validFrom: null,
  validUntil: null,
});
const slots = [
  slot("s1", "paa", 1, "08:00", "10:00"),
  slot("s2", "ia", 1, "10:00", "12:00"),
  slot("s3", "es", 2, "14:00", "16:00"),
  slot("s4", "paa", 3, "08:00", "10:00"),
  slot("s5", "tc", 4, "08:00", "10:00"),
];
const holiday = (date: string, title: string): AgendaEntry => ({ type: "holiday", id: `h-${date}`, date, title });
const exam = (date: string, title: string, courseId: string, weight: number | null = null): AgendaEntry => ({
  type: "event",
  id: `e-${title}`,
  date,
  kind: "exam",
  title,
  courseId,
  weight,
});

// What the database holds: lessons generated with the holidays removed.
function agenda(extra: AgendaEntry[] = [], useSlots = slots, period = term) {
  const holidays = extra.filter((e) => e.type === "holiday").map((e) => e.date);
  const lessons: AgendaEntry[] = generateLessons(period, useSlots, holidays).map((l) => ({
    type: "lesson",
    id: `${l.slotId}-${l.date}`,
    date: l.date,
    startTime: l.startTime,
    endTime: l.endTime,
    courseId: l.courseId,
    location: l.location,
  }));
  return { entries: [...lessons, ...extra], ghosts: ghostLessons(period, useSlots, holidays) };
}

describe("readCalendarQuery", () => {
  it("opens the week of today", () => {
    expect(readCalendarQuery({}, term, "2027-04-20")).toEqual({ view: "week", date: "2027-04-20" });
  });

  it("reads the view and the date from the URL", () => {
    expect(readCalendarQuery({ view: "month", date: "2027-05-10" }, term, "2027-04-20")).toEqual({
      view: "month",
      date: "2027-05-10",
    });
  });

  it("ignores an invalid view or date", () => {
    expect(readCalendarQuery({ view: "year", date: "2027-02-30" }, term, "2027-04-20")).toEqual({
      view: "week",
      date: "2027-04-20",
    });
    expect(readCalendarQuery({ date: ["2027-05-10", "x"] }, term, "2027-04-20").date).toBe("2027-04-20");
  });

  it("opens on the nearest day of the term when today is outside it", () => {
    expect(readCalendarQuery({}, term, "2026-12-14").date).toBe("2027-03-05");
    expect(readCalendarQuery({}, term, "2027-07-01").date).toBe("2027-06-04");
  });
});

describe("ghostLessons", () => {
  it("returns only the lessons a holiday took away", () => {
    // Wednesday 21/04 (Tiradentes) has PAA at 08:00.
    expect(ghostLessons(term, slots, ["2027-04-21"])).toEqual([
      { slotId: "s4", courseId: "paa", date: "2027-04-21", startTime: "08:00", endTime: "10:00", location: "Sala s4" },
    ]);
  });

  it("is empty without holidays, or for a holiday with no class", () => {
    expect(ghostLessons(term, slots, [])).toEqual([]);
    expect(ghostLessons(term, slots, ["2027-05-01"])).toEqual([]); // Saturday
  });
});

describe("buildWeekView", () => {
  it("builds a week with a holiday: its column has the ghost lessons, not real ones", () => {
    const { entries, ghosts } = agenda([holiday("2027-04-21", "Tiradentes"), exam("2027-04-22", "P1", "paa", 0.3)]);
    const week = buildWeekView({ term, entries, ghosts, slots, today: "2027-04-20", date: "2027-04-23" });

    expect(week.label).toBe("19/04 a 25/04");
    expect(week.isCurrent).toBe(true);
    expect(week.days.map((d) => d.date)).toEqual(["2027-04-19", "2027-04-20", "2027-04-21", "2027-04-22", "2027-04-23"]);
    expect(week.days[1].isToday).toBe(true);
    expect(week.days[2].holiday).toEqual({ id: "h-2027-04-21", title: "Tiradentes" });

    const eight = week.rows.find((r) => r.startTime === "08:00")!;
    const wednesday = eight.cells[2];
    expect(wednesday.lessons).toEqual([]);
    expect(wednesday.ghosts.map((g) => g.courseId)).toEqual(["paa"]);
    // Monday keeps its real lesson, without ghosts.
    expect(eight.cells[0].lessons.map((l) => l.courseId)).toEqual(["paa"]);
    expect(eight.cells[0].ghosts).toEqual([]);

    expect(week.events?.map((c) => c.events.map((e) => e.title))).toEqual([[], [], [], ["P1"], []]);
  });

  it("has the distinct start-end pairs of the term as rows, in order", () => {
    const { entries, ghosts } = agenda();
    const week = buildWeekView({ term, entries, ghosts, slots, today: "2027-04-20", date: "2027-04-20" });
    expect(week.rows.map((r) => `${r.startTime}-${r.endTime}`)).toEqual(["08:00-10:00", "10:00-12:00", "14:00-16:00"]);
    expect(week.events).toBeNull();
  });

  it("shows Saturday only when it has something, and Sunday on its own", () => {
    const { entries, ghosts } = agenda([holiday("2027-05-01", "Dia do Trabalho")]);
    const may = buildWeekView({ term, entries, ghosts, slots, today: "2027-04-20", date: "2027-04-28" });
    expect(may.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6]);

    const withSunday = agenda([exam("2027-05-09", "Prova de domingo", "ia")]);
    const week = buildWeekView({ term, ...withSunday, slots, today: "2027-04-20", date: "2027-05-05" });
    expect(week.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 7]);

    const saturdayClass = [...slots, slot("s9", "es", 6, "08:00", "12:00")];
    const withClass = agenda([], saturdayClass);
    const weekend = buildWeekView({ term, ...withClass, slots: saturdayClass, today: "2027-04-20", date: "2027-04-20" });
    expect(weekend.days.map((d) => d.weekday)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(weekend.rows.map((r) => `${r.startTime}-${r.endTime}`)).toContain("08:00-12:00");
  });

  it("handles a week that crosses the new year", () => {
    const winter = { startDate: "2026-12-01", endDate: "2027-02-26" };
    const { entries, ghosts } = agenda([holiday("2027-01-01", "Confraternização Universal")], slots, winter);
    const week = buildWeekView({ term: winter, entries, ghosts, slots, today: "2026-12-30", date: "2026-12-31" });
    expect(week.start).toBe("2026-12-28");
    expect(week.end).toBe("2027-01-03");
    expect(week.label).toBe("28/12 a 03/01");
    expect(week.isCurrent).toBe(true);
    expect(week.days.map((d) => d.date)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"]);
    expect(week.days[4].holiday?.title).toBe("Confraternização Universal");
    expect(week.previous).toBe("2026-12-21");
    expect(week.next).toBe("2027-01-04");
  });

  it("marks the days outside a term that starts in the middle of the week", () => {
    const { entries, ghosts } = agenda();
    // The term starts on Friday 05/03.
    const week = buildWeekView({ term, entries, ghosts, slots, today: "2027-03-05", date: "2027-03-05" });
    expect(week.days.map((d) => [d.date, d.inTerm])).toEqual([
      ["2027-03-01", false],
      ["2027-03-02", false],
      ["2027-03-03", false],
      ["2027-03-04", false],
      ["2027-03-05", true],
    ]);
    // No lesson before the start.
    expect(week.rows.flatMap((r) => r.cells.flatMap((c) => c.lessons))).toEqual([]);
  });

  it("puts two lessons at the same time in the same cell", () => {
    const twin = [...slots, slot("s7", "ia", 1, "08:00", "10:00")];
    const { entries, ghosts } = agenda([], twin);
    const week = buildWeekView({ term, entries, ghosts, slots: twin, today: "2027-04-20", date: "2027-04-19" });
    expect(week.rows[0].cells[0].lessons.map((l) => l.courseId)).toEqual(["ia", "paa"]);
    // The pair 08:00-10:00 is one row, not two.
    expect(week.rows.filter((r) => r.startTime === "08:00")).toHaveLength(1);
  });
});

describe("buildMonthView", () => {
  it("lays April 2027 Monday to Sunday, with days of other months", () => {
    const { entries, ghosts } = agenda([holiday("2027-04-21", "Tiradentes"), exam("2027-04-22", "P1", "paa")]);
    const month = buildMonthView({ term, entries, ghosts, today: "2027-04-20", date: "2027-04-20" });

    expect(month.label).toBe("Abril de 2027");
    expect(month.previous).toBe("2027-03-01");
    expect(month.next).toBe("2027-05-01");
    expect(month.weeks).toHaveLength(5);
    // 01/04/2027 is a Thursday: the grid starts on Monday 29/03.
    expect(month.weeks[0].map((d) => [d.date, d.inMonth])).toEqual([
      ["2027-03-29", false],
      ["2027-03-30", false],
      ["2027-03-31", false],
      ["2027-04-01", true],
      ["2027-04-02", true],
      ["2027-04-03", true],
      ["2027-04-04", true],
    ]);
    expect(month.weeks[4].at(-1)).toMatchObject({ date: "2027-05-02", inMonth: false });

    const day = (date: string) => month.weeks.flat().find((d) => d.date === date)!;
    expect(day("2027-04-20")).toMatchObject({ isToday: true, inTerm: true });
    expect(day("2027-04-21").holiday?.title).toBe("Tiradentes");
    expect(day("2027-04-21").lessons).toEqual([]);
    expect(day("2027-04-22").events.map((e) => e.title)).toEqual(["P1"]);
    expect(day("2027-04-19").lessons.map((l) => l.startTime)).toEqual(["08:00", "10:00"]);
  });

  it("marks days outside the term in a month the term starts in", () => {
    const { entries, ghosts } = agenda();
    const march = buildMonthView({ term, entries, ghosts, today: "2027-04-20", date: "2027-03-15" });
    const day = (date: string) => march.weeks.flat().find((d) => d.date === date)!;
    expect(day("2027-03-04").inTerm).toBe(false);
    expect(day("2027-03-05").inTerm).toBe(true);
    expect(day("2027-03-01").lessons).toEqual([]);
  });

  it("moves across the year", () => {
    const { entries, ghosts } = agenda();
    const december = buildMonthView({ term, entries, ghosts, today: "2027-04-20", date: "2026-12-10" });
    expect(december.label).toBe("Dezembro de 2026");
    expect(december.next).toBe("2027-01-01");
    const january = buildMonthView({ term, entries, ghosts, today: "2027-04-20", date: "2027-01-31" });
    expect(january.previous).toBe("2026-12-01");
  });
});

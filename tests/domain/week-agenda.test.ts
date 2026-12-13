import { describe, expect, it } from "vitest";
import { type AgendaEntry, groupByWeek } from "../../src/domain/week-agenda";

// Wednesday 2026-08-05 to Friday 2026-12-11.
const term = { startDate: "2026-08-05", endDate: "2026-12-11" };

const lesson = (date: string, startTime = "08:00", courseId = "calc"): AgendaEntry => ({
  type: "lesson",
  id: `${courseId}-${date}-${startTime}`,
  date,
  startTime,
  endTime: "10:00",
  courseId,
  location: null,
});

describe("groupByWeek", () => {
  it("covers the term in Monday-to-Sunday weeks, empty weeks included", () => {
    const weeks = groupByWeek(term, [], "2026-09-15");
    expect(weeks[0]).toMatchObject({ start: "2026-08-03", end: "2026-08-09", days: [] });
    expect(weeks.at(-1)).toMatchObject({ start: "2026-12-07", end: "2026-12-13" });
    expect(weeks).toHaveLength(19);
  });

  it("marks only the week that contains today", () => {
    const weeks = groupByWeek(term, [], "2026-09-13"); // a Sunday
    expect(weeks.filter((w) => w.isCurrent).map((w) => w.start)).toEqual(["2026-09-07"]);
  });

  it("has no current week before or after the term", () => {
    expect(groupByWeek(term, [], "2026-07-01").some((w) => w.isCurrent)).toBe(false);
    expect(groupByWeek(term, [], "2027-01-10").some((w) => w.isCurrent)).toBe(false);
  });

  it("puts each entry on its day, with the ISO weekday, and only days that have something", () => {
    const weeks = groupByWeek(term, [lesson("2026-08-10"), lesson("2026-08-12")], "2026-08-10");
    expect(weeks[1].days.map((d) => [d.date, d.weekday])).toEqual([
      ["2026-08-10", 1],
      ["2026-08-12", 3],
    ]);
  });

  it("orders a day: holiday, then exams and assignments, then lessons by time", () => {
    const entries: AgendaEntry[] = [
      lesson("2026-10-02", "14:00", "phys"),
      lesson("2026-10-02", "08:00", "calc"),
      { type: "event", id: "p1", date: "2026-10-02", kind: "exam", title: "P1", courseId: "calc", weight: 0.3 },
      { type: "holiday", id: "h", date: "2026-10-02", title: "Feriado" },
    ];
    const day = groupByWeek(term, entries, "2026-10-02").flatMap((w) => w.days)[0];
    expect(day.entries.map((e) => e.id)).toEqual(["h", "p1", "calc-2026-10-02-08:00", "phys-2026-10-02-14:00"]);
  });

  it("widens the range for an entry outside the term instead of dropping it", () => {
    const weeks = groupByWeek(term, [lesson("2026-12-16")], "2026-12-16");
    expect(weeks.at(-1)).toMatchObject({ start: "2026-12-14", isCurrent: true });
    expect(weeks.at(-1)?.days[0].date).toBe("2026-12-16");
  });

  it("gives the same weeks in any computer time zone", () => {
    const original = process.env.TZ;
    const results = ["America/Sao_Paulo", "UTC", "Asia/Tokyo"].map((tz) => {
      process.env.TZ = tz;
      return JSON.stringify(groupByWeek(term, [lesson("2026-08-10")], "2026-08-10"));
    });
    process.env.TZ = original;
    expect(new Set(results).size).toBe(1);
  });
});

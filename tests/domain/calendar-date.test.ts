import { describe, expect, it } from "vitest";
import { fromDayNumber, isoWeekday, toDayNumber } from "../../src/domain/calendar-date";

describe("calendar dates", () => {
  it("counts days from 1970-01-01", () => {
    expect(toDayNumber("1970-01-01")).toBe(0);
    expect(toDayNumber("1970-01-02")).toBe(1);
    expect(toDayNumber("1969-12-31")).toBe(-1);
    expect(toDayNumber("2000-03-01")).toBe(11017);
  });

  it("goes back and forth for every day from 1900 to 2100", () => {
    const start = toDayNumber("1900-01-01");
    const end = toDayNumber("2100-12-31");
    let previous = fromDayNumber(start - 1);
    for (let day = start; day <= end; day++) {
      const iso = fromDayNumber(day);
      expect(iso > previous).toBe(true);
      expect(toDayNumber(iso)).toBe(day);
      previous = iso;
    }
  });

  it("knows leap years", () => {
    expect(fromDayNumber(toDayNumber("2024-02-28") + 1)).toBe("2024-02-29");
    expect(fromDayNumber(toDayNumber("2026-02-28") + 1)).toBe("2026-03-01");
    expect(fromDayNumber(toDayNumber("2000-02-28") + 1)).toBe("2000-02-29");
    expect(fromDayNumber(toDayNumber("2100-02-28") + 1)).toBe("2100-03-01");
  });

  it("gives the ISO weekday (1 = Monday, 7 = Sunday)", () => {
    expect(isoWeekday(toDayNumber("1970-01-01"))).toBe(4); // Thursday
    expect(isoWeekday(toDayNumber("2026-12-07"))).toBe(1); // Monday
    expect(isoWeekday(toDayNumber("2026-12-10"))).toBe(4); // Thursday
    expect(isoWeekday(toDayNumber("2026-12-13"))).toBe(7); // Sunday
    expect(isoWeekday(toDayNumber("1969-12-28"))).toBe(7); // Sunday, before day 0
  });

  it("rejects text that is not a real YYYY-MM-DD date", () => {
    for (const bad of ["2026-02-30", "2026-13-01", "2026-8-3", "03/08/2026", "2026-08-03T00:00", ""]) {
      expect(() => toDayNumber(bad)).toThrow(/Data inválida/);
    }
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { generateLessons, type ScheduleSlotInput } from "../../src/domain/generate-lessons";

// Term from Wednesday 05/08/2026 to Friday 11/12/2026: starts and ends mid-week.
const term = { startDate: "2026-08-05", endDate: "2026-12-11" };

const MON = 1;
const TUE = 2;
const WED = 3;
const FRI = 5;

function slot(overrides: Partial<ScheduleSlotInput> & Pick<ScheduleSlotInput, "id" | "weekday">): ScheduleSlotInput {
  return {
    courseId: "course-a",
    startTime: "08:00",
    endTime: "10:00",
    location: null,
    validFrom: null,
    validUntil: null,
    ...overrides,
  };
}

const dates = (lessons: { date: string }[]) => lessons.map((lesson) => lesson.date);

describe("generateLessons", () => {
  describe("term that starts and ends mid-week", () => {
    it("starts a Monday slot on the first Monday after the start", () => {
      const lessons = generateLessons(term, [slot({ id: "s1", weekday: MON })], []);
      expect(lessons[0].date).toBe("2026-08-10");
      expect(lessons.at(-1)?.date).toBe("2026-12-07");
      expect(lessons).toHaveLength(18);
    });

    it("includes a lesson on the first day of the term", () => {
      const lessons = generateLessons(term, [slot({ id: "s1", weekday: WED })], []);
      expect(lessons[0].date).toBe("2026-08-05");
      expect(lessons.at(-1)?.date).toBe("2026-12-09");
    });

    it("includes a lesson on the last day of the term", () => {
      const lessons = generateLessons(term, [slot({ id: "s1", weekday: FRI })], []);
      expect(lessons[0].date).toBe("2026-08-07");
      expect(lessons.at(-1)?.date).toBe("2026-12-11");
    });

    it("copies course, times, location and slot to each lesson", () => {
      const [first] = generateLessons(
        term,
        [slot({ id: "s1", weekday: WED, courseId: "course-b", startTime: "14:00", endTime: "15:40", location: "lab 3" })],
        [],
      );
      expect(first).toEqual({
        slotId: "s1",
        courseId: "course-b",
        date: "2026-08-05",
        startTime: "14:00",
        endTime: "15:40",
        location: "lab 3",
      });
    });
  });

  it("drops the lesson that falls on a holiday", () => {
    // 07/09/2026 (Independence Day) is a Monday.
    const lessons = generateLessons(term, [slot({ id: "s1", weekday: MON })], ["2026-09-07"]);
    expect(dates(lessons)).not.toContain("2026-09-07");
    expect(dates(lessons)).toContain("2026-08-31");
    expect(dates(lessons)).toContain("2026-09-14");
    expect(lessons).toHaveLength(17);
  });

  it("ignores a holiday with no lesson that day", () => {
    const lessons = generateLessons(term, [slot({ id: "s1", weekday: MON })], ["2026-09-08"]);
    expect(lessons).toHaveLength(18);
  });

  describe("schedule change from a date", () => {
    // From Monday 05/10/2026, the Monday class moves from 08:00 to 10:00.
    const before = slot({ id: "old", weekday: MON, validUntil: "2026-10-04" });
    const after = slot({ id: "new", weekday: MON, startTime: "10:00", endTime: "12:00", validFrom: "2026-10-05" });

    it("uses the old slot before the date and the new one from it", () => {
      const lessons = generateLessons(term, [before, after], []);
      const old = lessons.filter((lesson) => lesson.slotId === "old");
      const current = lessons.filter((lesson) => lesson.slotId === "new");
      expect(old.at(-1)?.date).toBe("2026-09-28");
      expect(current[0].date).toBe("2026-10-05");
      expect(current.every((lesson) => lesson.startTime === "10:00")).toBe(true);
      expect(lessons).toHaveLength(18);
    });

    it("has a single lesson on the change day", () => {
      const lessons = generateLessons(term, [before, after], []);
      expect(lessons.filter((lesson) => lesson.date === "2026-10-05")).toEqual([
        expect.objectContaining({ slotId: "new", startTime: "10:00" }),
      ]);
    });

    it("moves the class to another weekday from a mid-week date", () => {
      // From Wednesday 07/10, the Monday class becomes a Thursday class.
      const lessons = generateLessons(
        term,
        [
          slot({ id: "old", weekday: MON, validUntil: "2026-10-06" }),
          slot({ id: "new", weekday: 4, validFrom: "2026-10-07" }),
        ],
        [],
      );
      expect(dates(lessons)).toContain("2026-10-05"); // last Monday
      expect(dates(lessons)).not.toContain("2026-10-12");
      expect(dates(lessons)).toContain("2026-10-08"); // first Thursday
      expect(new Set(dates(lessons)).size).toBe(lessons.length);
    });
  });

  describe("validity outside the term", () => {
    it("cuts a validity that starts before and ends after the term", () => {
      const wide = slot({ id: "s1", weekday: WED, validFrom: "2026-07-01", validUntil: "2027-03-01" });
      const open = slot({ id: "s1", weekday: WED });
      expect(generateLessons(term, [wide], [])).toEqual(generateLessons(term, [open], []));
    });

    it("gives no lessons for a validity entirely outside the term", () => {
      const lessons = generateLessons(
        term,
        [slot({ id: "s1", weekday: WED, validFrom: "2027-01-01", validUntil: "2027-06-30" })],
        [],
      );
      expect(lessons).toEqual([]);
    });

    it("respects a validity that ends inside the term", () => {
      const lessons = generateLessons(term, [slot({ id: "s1", weekday: WED, validUntil: "2026-08-19" })], []);
      expect(dates(lessons)).toEqual(["2026-08-05", "2026-08-12", "2026-08-19"]);
    });
  });

  it("gives two lessons when a course has two slots on the same day", () => {
    const lessons = generateLessons(
      term,
      [
        slot({ id: "afternoon", weekday: TUE, startTime: "14:00", endTime: "16:00" }),
        slot({ id: "morning", weekday: TUE, startTime: "08:00", endTime: "10:00" }),
      ],
      [],
    );
    const firstDay = lessons.filter((lesson) => lesson.date === "2026-08-11");
    expect(firstDay.map((lesson) => lesson.startTime)).toEqual(["08:00", "14:00"]);
    expect(lessons).toHaveLength(36);
  });

  it("gives no lessons to a course without slots", () => {
    const lessons = generateLessons(term, [slot({ id: "s1", weekday: MON, courseId: "course-a" })], []);
    expect(lessons.some((lesson) => lesson.courseId === "course-c")).toBe(false);
    expect(generateLessons(term, [], [])).toEqual([]);
  });

  it("sorts lessons by date, then time", () => {
    const lessons = generateLessons(
      term,
      [
        slot({ id: "fri", weekday: FRI, courseId: "course-b" }),
        slot({ id: "wed-late", weekday: WED, startTime: "16:00", endTime: "18:00" }),
        slot({ id: "wed-early", weekday: WED, courseId: "course-b" }),
      ],
      [],
    );
    expect(lessons.slice(0, 3).map((lesson) => lesson.slotId)).toEqual(["wed-early", "wed-late", "fri"]);
  });

  it("rejects an invalid weekday", () => {
    expect(() => generateLessons(term, [slot({ id: "s1", weekday: 0 })], [])).toThrow(/Dia da semana/);
    expect(() => generateLessons(term, [slot({ id: "s1", weekday: 8 })], [])).toThrow(/Dia da semana/);
  });

  describe("dates as YYYY-MM-DD text, without time zone", () => {
    const originalTz = process.env.TZ;
    afterEach(() => {
      process.env.TZ = originalTz;
    });

    it("returns every date as YYYY-MM-DD text", () => {
      const lessons = generateLessons(term, [slot({ id: "s1", weekday: MON }), slot({ id: "s2", weekday: FRI })], []);
      for (const lesson of lessons) {
        expect(lesson.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    });

    it("gives the same lessons in any time zone of the computer", () => {
      const slots = [slot({ id: "s1", weekday: MON }), slot({ id: "s2", weekday: FRI })];
      const results = ["UTC", "America/Sao_Paulo", "America/Noronha", "Pacific/Kiritimati", "Pacific/Pago_Pago"].map(
        (zone) => {
          process.env.TZ = zone;
          return generateLessons(term, slots, ["2026-09-07"]);
        },
      );
      for (const result of results) expect(result).toEqual(results[0]);
    });

    it("rejects dates in another format or that do not exist", () => {
      expect(() => generateLessons({ startDate: "05/08/2026", endDate: "2026-12-11" }, [], [])).toThrow(/Data inválida/);
      expect(() => generateLessons(term, [], ["2026-02-30"])).toThrow(/Data inválida/);
      expect(() =>
        generateLessons(term, [slot({ id: "s1", weekday: MON, validFrom: "2026-8-5" })], []),
      ).toThrow(/Data inválida/);
    });
  });
});

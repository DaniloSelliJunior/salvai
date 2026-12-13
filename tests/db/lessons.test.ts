import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { syncTermLessons } from "../../src/db/lessons";
import type { Db } from "../../src/db/open";
import { events, lessons, scheduleSlots } from "../../src/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
let s: ReturnType<typeof seed>;

beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
  s = seed(db);
});

afterEach(() => ctx.cleanup());

const allLessons = () => db.select().from(lessons).orderBy(asc(lessons.date)).all();

// Term from Wednesday 05/08/2026 to Friday 11/12/2026 (seed default).
describe("syncTermLessons", () => {
  it("creates the lessons of every course from the slots", () => {
    const term = s.term();
    const calculus = s.course(term.id, "Cálculo");
    const physics = s.course(term.id, "Física");
    s.slot(calculus.id, { weekday: 1 }); // Mondays: 18
    s.slot(physics.id, { weekday: 5 }); // Fridays: 19

    expect(syncTermLessons(db, term.id)).toEqual({ added: 37, removed: 0 });
    expect(allLessons().filter((lesson) => lesson.courseId === physics.id).at(-1)?.date).toBe("2026-12-11");
  });

  it("skips holidays from the events table", () => {
    const term = s.term();
    const course = s.course(term.id);
    s.slot(course.id, { weekday: 1 });
    s.holiday(term.id, "2026-09-07");
    syncTermLessons(db, term.id);
    expect(allLessons().map((lesson) => lesson.date)).not.toContain("2026-09-07");
    expect(allLessons()).toHaveLength(17);
  });

  it("does nothing the second time, and keeps the ids", () => {
    const term = s.term();
    s.slot(s.course(term.id).id, { weekday: 3 });
    syncTermLessons(db, term.id);
    const before = allLessons().map((lesson) => lesson.id);
    expect(syncTermLessons(db, term.id)).toEqual({ added: 0, removed: 0 });
    expect(allLessons().map((lesson) => lesson.id)).toEqual(before);
  });

  it("removes only the lesson of a new holiday, keeping the others' ids", () => {
    const term = s.term();
    s.slot(s.course(term.id).id, { weekday: 1 });
    syncTermLessons(db, term.id);
    const kept = allLessons().filter((lesson) => lesson.date !== "2026-10-12");

    s.holiday(term.id, "2026-10-12");
    expect(syncTermLessons(db, term.id)).toEqual({ added: 0, removed: 1 });
    expect(allLessons()).toEqual(kept);
  });

  it("brings the lesson back when the holiday is removed", () => {
    const term = s.term();
    s.slot(s.course(term.id).id, { weekday: 1 });
    const holiday = s.holiday(term.id, "2026-10-12");
    syncTermLessons(db, term.id);
    db.delete(events).where(eq(events.id, holiday.id)).run();
    expect(syncTermLessons(db, term.id)).toEqual({ added: 1, removed: 0 });
  });

  it("follows a schedule change from a date without a duplicate on that day", () => {
    const term = s.term();
    const course = s.course(term.id);
    const old = s.slot(course.id, { weekday: 1 });
    syncTermLessons(db, term.id);

    // From Monday 05/10, the class moves to 10:00: the old slot ends the day before.
    db.update(scheduleSlots).set({ validUntil: "2026-10-04" }).where(eq(scheduleSlots.id, old.id)).run();
    s.slot(course.id, { weekday: 1, startTime: "10:00", endTime: "12:00", validFrom: "2026-10-05" });

    expect(syncTermLessons(db, term.id)).toEqual({ added: 10, removed: 10 });
    expect(allLessons().filter((lesson) => lesson.date === "2026-10-05")).toHaveLength(1);
    expect(allLessons()).toHaveLength(18);
  });

  it("only touches the given term", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    s.slot(s.course(term1.id).id, { weekday: 1 });
    s.slot(s.course(term2.id).id, { weekday: 1 });
    syncTermLessons(db, term1.id);
    syncTermLessons(db, term2.id);
    const term2Count = allLessons().filter((lesson) => lesson.date >= "2027-01-01").length;

    s.holiday(term1.id, "2026-09-07");
    syncTermLessons(db, term1.id);
    expect(allLessons().filter((lesson) => lesson.date >= "2027-01-01")).toHaveLength(term2Count);
  });

  it("removes every lesson of a slot before the slot itself can be deleted", () => {
    const term = s.term();
    const slot = s.slot(s.course(term.id).id, { weekday: 1 });
    syncTermLessons(db, term.id);
    db.update(scheduleSlots).set({ validFrom: "2027-01-01", validUntil: "2027-01-31" }).where(eq(scheduleSlots.id, slot.id)).run();
    expect(syncTermLessons(db, term.id)).toEqual({ added: 0, removed: 18 });
    db.delete(scheduleSlots).where(eq(scheduleSlots.id, slot.id)).run();
    expect(db.select().from(scheduleSlots).all()).toEqual([]);
  });

  it("fails for a term that does not exist", () => {
    expect(() => syncTermLessons(db, crypto.randomUUID())).toThrow(/Semestre não encontrado/);
  });
});

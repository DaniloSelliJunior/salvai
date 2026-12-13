import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createAssessment,
  createHoliday,
  createScheduleSlot,
  deleteAssessment,
  deleteHoliday,
  deleteScheduleSlot,
  listCourseAssessments,
  listCourseSlots,
  listTermHolidays,
} from "../../src/db/calendar";
import type { Db } from "../../src/db/open";
import { events, lessons, scheduleSlots } from "../../src/db/schema";
import type { SlotInput } from "../../src/domain/schemas";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

// Term from Wednesday 2026-08-05 to Friday 2026-12-11 (seed default): 18
// Mondays, from 2026-08-10 to 2026-12-07.

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
let s: ReturnType<typeof seed>;

beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
  s = seed(db);
});

afterEach(() => ctx.cleanup());

const monday = (values: Partial<SlotInput> = {}): SlotInput => ({
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: null,
  validFrom: null,
  validUntil: null,
  ...values,
});

const lessonDates = (slotId: string) =>
  db.select({ date: lessons.date }).from(lessons).where(eq(lessons.slotId, slotId)).orderBy(lessons.date).all().map((l) => l.date);

function setup() {
  const term = s.term();
  const course = s.course(term.id);
  return { term, course };
}

describe("createScheduleSlot", () => {
  it("saves the slot and generates its lessons in the same step", () => {
    const { course } = setup();
    const result = createScheduleSlot(db, course, monday({ location: "sala 12" }));
    if (!result.ok) throw new Error("expected ok");
    expect(result.value).toMatchObject({ termId: course.termId, courseId: course.id, location: "sala 12" });
    expect(lessonDates(result.value.id)).toHaveLength(18);
    expect(listCourseSlots(db, course.id)).toEqual([expect.objectContaining({ id: result.value.id, lessonCount: 18 })]);
  });

  it("refuses a conflicting slot, names the one it conflicts with and saves nothing", () => {
    const { course } = setup();
    const first = createScheduleSlot(db, course, monday());
    const second = createScheduleSlot(db, course, monday({ startTime: "09:00", endTime: "11:00" }));
    expect(second).toEqual({ ok: false, conflict: expect.objectContaining({ id: first.ok && first.value.id }) });
    expect(db.select().from(scheduleSlots).all()).toHaveLength(1);
    expect(db.select().from(lessons).all()).toHaveLength(18);
  });

  it("accepts hours that only touch, and the same hours in another course", () => {
    const { term, course } = setup();
    const physics = s.course(term.id, "Física");
    expect(createScheduleSlot(db, course, monday()).ok).toBe(true);
    expect(createScheduleSlot(db, course, monday({ startTime: "10:00", endTime: "12:00" })).ok).toBe(true);
    expect(createScheduleSlot(db, physics, monday()).ok).toBe(true);
  });

  it("accepts a schedule change from a date, with a single lesson on the day of the change", () => {
    const { course } = setup();
    const old = createScheduleSlot(db, course, monday({ validUntil: "2026-10-04" }));
    const changed = createScheduleSlot(db, course, monday({ startTime: "14:00", endTime: "16:00", validFrom: "2026-10-05" }));
    if (!old.ok || !changed.ok) throw new Error("expected ok");
    expect(lessonDates(old.value.id).at(-1)).toBe("2026-09-28");
    expect(lessonDates(changed.value.id)[0]).toBe("2026-10-05");
    expect(db.select().from(lessons).where(eq(lessons.date, "2026-10-05")).all()).toHaveLength(1);
  });

  it("refuses a change whose validity overlaps the old one", () => {
    const { course } = setup();
    createScheduleSlot(db, course, monday({ validUntil: "2026-10-05" }));
    expect(createScheduleSlot(db, course, monday({ validFrom: "2026-10-05" })).ok).toBe(false);
  });

  it("does not see slots of another term", () => {
    const { course } = setup();
    const otherTerm = s.term("2027/1", "2027-02-01", "2027-07-01");
    const otherCourse = s.course(otherTerm.id, "Cálculo");
    createScheduleSlot(db, otherCourse, monday());
    expect(createScheduleSlot(db, course, monday()).ok).toBe(true);
  });
});

describe("deleteScheduleSlot", () => {
  it("removes the lessons first, then the slot", () => {
    const { course } = setup();
    const result = createScheduleSlot(db, course, monday());
    if (!result.ok) throw new Error("expected ok");
    expect(deleteScheduleSlot(db, course, result.value.id)).toBe(true);
    expect(db.select().from(scheduleSlots).all()).toEqual([]);
    expect(db.select().from(lessons).all()).toEqual([]);
  });

  it("does not remove a slot of another course", () => {
    const { term, course } = setup();
    const physics = s.course(term.id, "Física");
    const result = createScheduleSlot(db, course, monday());
    if (!result.ok) throw new Error("expected ok");
    expect(deleteScheduleSlot(db, physics, result.value.id)).toBe(false);
    expect(db.select().from(lessons).all()).toHaveLength(18);
  });
});

describe("holidays", () => {
  it("removes the lessons of that day in every course, and brings them back when deleted", () => {
    const { term, course } = setup();
    const physics = s.course(term.id, "Física");
    createScheduleSlot(db, course, monday());
    createScheduleSlot(db, physics, monday({ startTime: "10:00", endTime: "12:00" }));
    const onHoliday = () => db.select().from(lessons).where(eq(lessons.date, "2026-09-07")).all();
    expect(onHoliday()).toHaveLength(2);

    const holiday = createHoliday(db, term.id, { title: "Independência", date: "2026-09-07" });
    expect(onHoliday()).toEqual([]);
    expect(listTermHolidays(db, term.id)).toEqual([expect.objectContaining({ title: "Independência", courseId: null })]);

    expect(deleteHoliday(db, term.id, holiday.id)).toBe(true);
    expect(onHoliday()).toHaveLength(2);
  });

  it("keeps the lessons away while another holiday is on the same date", () => {
    const { term, course } = setup();
    createScheduleSlot(db, course, monday());
    const a = createHoliday(db, term.id, { title: "Feriado", date: "2026-09-07" });
    createHoliday(db, term.id, { title: "Ponto facultativo", date: "2026-09-07" });
    deleteHoliday(db, term.id, a.id);
    expect(db.select().from(lessons).where(eq(lessons.date, "2026-09-07")).all()).toEqual([]);
  });

  it("does not delete a holiday of another term, nor an exam", () => {
    const { term, course } = setup();
    const otherTerm = s.term("2027/1", "2027-02-01", "2027-07-01");
    const holiday = createHoliday(db, term.id, { title: "Feriado", date: "2026-09-07" });
    const exam = createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3 });
    if (!exam.ok) throw new Error("expected ok");
    expect(deleteHoliday(db, otherTerm.id, holiday.id)).toBe(false);
    expect(deleteHoliday(db, term.id, exam.value.eventId!)).toBe(false);
  });
});

describe("assessments", () => {
  it("creates the event when there is a date, and lists dated ones first", () => {
    const { course } = setup();
    createAssessment(db, course, { name: "Trabalho final", kind: "assignment", date: null, weight: null });
    createAssessment(db, course, { name: "P2", kind: "exam", date: "2026-11-06", weight: 0.4 });
    createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3 });
    expect(listCourseAssessments(db, course.id)).toEqual([
      expect.objectContaining({ name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3 }),
      expect.objectContaining({ name: "P2", kind: "exam", date: "2026-11-06", weight: 0.4 }),
      expect.objectContaining({ name: "Trabalho final", kind: null, date: null, weight: null, eventId: null }),
    ]);
    const exams = db.select().from(events).where(eq(events.courseId, course.id)).all();
    expect(exams.map((e) => [e.title, e.kind])).toEqual(
      expect.arrayContaining([
        ["P1", "exam"],
        ["P2", "exam"],
      ]),
    );
  });

  it("refuses a repeated name in the course and leaves no event behind", () => {
    const { course } = setup();
    createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-10-02", weight: null });
    expect(createAssessment(db, course, { name: " p1 ", kind: "exam", date: "2026-10-09", weight: null })).toEqual({
      ok: false,
      reason: "duplicate_name",
    });
    expect(db.select().from(events).all()).toHaveLength(1);
  });

  it("deletes the assessment and its event", () => {
    const { term, course } = setup();
    const created = createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3 });
    if (!created.ok) throw new Error("expected ok");
    const physics = s.course(term.id, "Física");
    expect(deleteAssessment(db, physics, created.value.id)).toBe(false);
    expect(deleteAssessment(db, course, created.value.id)).toBe(true);
    expect(listCourseAssessments(db, course.id)).toEqual([]);
    expect(db.select().from(events).all()).toEqual([]);
  });

  it("does not change the lessons (exams do not cancel classes)", () => {
    const { course } = setup();
    createScheduleSlot(db, course, monday());
    createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-08-10", weight: null });
    expect(db.select().from(lessons).all()).toHaveLength(18);
  });
});

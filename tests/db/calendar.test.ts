import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  addHolidays,
  createAssessment,
  createHoliday,
  createScheduleSlot,
  deleteAssessment,
  deleteHoliday,
  deleteScheduleSlot,
  listCourseAssessments,
  listCourseSlots,
  listTermAgenda,
  listTermHolidays,
  replaceSlotFrom,
  updateAssessment,
  updateHoliday,
  updateScheduleSlot,
} from "../../src/db/calendar";
import type { Db } from "../../src/db/open";
import { assessments, events, lessons, scheduleSlots } from "../../src/db/schema";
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
    expect(second).toEqual({
      ok: false,
      reason: "conflict",
      conflict: expect.objectContaining({ id: first.ok && first.value.id }),
    });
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

describe("replaceSlotFrom", () => {
  const afternoon = { validFrom: "2026-10-05", weekday: 1, startTime: "14:00", endTime: "16:00", location: "Lab 3" };
  const allSlots = () => db.select().from(scheduleSlots).orderBy(scheduleSlots.id).all();
  const allLessons = () => db.select().from(lessons).orderBy(lessons.id).all();

  function withSlot(values: Partial<SlotInput> = {}) {
    const { term, course } = setup();
    const created = createScheduleSlot(db, course, monday(values));
    if (!created.ok) throw new Error("expected ok");
    return { term, course, old: created.value };
  }

  it("keeps the past lessons with the same ids and swaps the ones from the date on", () => {
    const { course, old } = withSlot();
    const before = allLessons();
    const past = before.filter((lesson) => lesson.date < "2026-10-05");

    const result = replaceSlotFrom(db, course, old.id, afternoon);
    if (!result.ok) throw new Error("expected ok");
    const { previous, next } = result.value;
    expect(previous).toMatchObject({ id: old.id, startTime: "08:00", validFrom: null, validUntil: "2026-10-04" });
    expect(next).toMatchObject({ ...afternoon, validUntil: null, courseId: course.id, termId: course.termId });

    const after = allLessons();
    expect(after.filter((lesson) => lesson.slotId === old.id)).toEqual(past);
    expect(past).toHaveLength(8);
    expect(lessonDates(next.id)).toHaveLength(10);
    expect(lessonDates(next.id)[0]).toBe("2026-10-05");
    const kept = new Set(before.map((lesson) => lesson.id));
    expect(after.filter((lesson) => lesson.slotId === next.id && kept.has(lesson.id))).toEqual([]);
    expect(after.filter((lesson) => lesson.date === "2026-10-05")).toHaveLength(1);
  });

  it("gives the new slot the end of validity, but not the source file", () => {
    const { term, course, old } = withSlot({ validUntil: "2026-10-31" });
    const material = s.material(term.id);
    db.update(scheduleSlots).set({ sourceMaterialId: material.id }).where(eq(scheduleSlots.id, old.id)).run();
    const result = replaceSlotFrom(db, course, old.id, afternoon);
    if (!result.ok) throw new Error("expected ok");
    expect(result.value.previous.sourceMaterialId).toBe(material.id);
    expect(result.value.next).toMatchObject({ sourceMaterialId: null, validUntil: "2026-10-31" });
    expect(lessonDates(result.value.next.id)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26"]);
  });

  it("skips the holidays in the new lessons too", () => {
    const { term, course, old } = withSlot();
    createHoliday(db, term.id, { title: "Aparecida", date: "2026-10-12" });
    const result = replaceSlotFrom(db, course, old.id, afternoon);
    if (!result.ok) throw new Error("expected ok");
    expect(lessonDates(result.value.next.id)).not.toContain("2026-10-12");
  });

  it("changes nothing on a conflict or another refusal", () => {
    const { course, old } = withSlot();
    createScheduleSlot(db, course, monday({ startTime: "15:00", endTime: "17:00" }));
    const before = { slots: allSlots(), lessons: allLessons() };
    expect(replaceSlotFrom(db, course, old.id, afternoon)).toMatchObject({ ok: false, reason: "conflict" });
    expect(replaceSlotFrom(db, course, old.id, { ...afternoon, validFrom: "2026-08-05" })).toMatchObject({
      ok: false,
      reason: "first_day",
    });
    expect({ slots: allSlots(), lessons: allLessons() }).toEqual(before);
  });

  it("undoes the shortened slot when the write fails halfway", () => {
    const { course, old } = withSlot();
    const before = { slots: allSlots(), lessons: allLessons() };
    // Fails at the very end: the old slot is already shortened, the new one
    // created and the old lessons removed.
    db.run("CREATE TRIGGER no_lessons BEFORE INSERT ON lessons BEGIN SELECT RAISE(ABORT, 'simulated'); END");
    expect(() => replaceSlotFrom(db, course, old.id, afternoon)).toThrow();
    expect({ slots: allSlots(), lessons: allLessons() }).toEqual(before);
  });

  it("does not touch a slot of another course", () => {
    const { term, old } = withSlot();
    const physics = s.course(term.id, "Física");
    expect(replaceSlotFrom(db, physics, old.id, afternoon)).toEqual({ ok: false, reason: "not_found" });
    expect(allSlots()).toHaveLength(1);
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
      expect.objectContaining({ name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3, hasGrade: false }),
      expect.objectContaining({ name: "P2", kind: "exam", date: "2026-11-06", weight: 0.4 }),
      expect.objectContaining({ name: "Trabalho final", kind: "assignment", date: null, weight: null, eventId: null }),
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

describe("updateScheduleSlot", () => {
  function created(course: { id: string; termId: string }, values: Partial<SlotInput> = {}) {
    const result = createScheduleSlot(db, course, monday(values));
    if (!result.ok) throw new Error("expected ok");
    return result.value;
  }

  it("moves the lessons to the new weekday in the same step", () => {
    const { course } = setup();
    const slot = created(course);
    const result = updateScheduleSlot(db, course, slot.id, monday({ weekday: 3 }));
    expect(result).toMatchObject({ ok: true, value: { weekday: 3 } });
    // Wednesdays from 2026-08-05 to 2026-12-09: 19.
    expect(lessonDates(slot.id)).toHaveLength(19);
    expect(lessonDates(slot.id)[0]).toBe("2026-08-05");
  });

  it("keeps the lesson ids when only the time or place changes", () => {
    const { course } = setup();
    const slot = created(course);
    const before = db.select({ id: lessons.id }).from(lessons).orderBy(lessons.date).all();
    updateScheduleSlot(db, course, slot.id, monday({ startTime: "09:00", endTime: "11:00", location: "Lab 3" }));
    expect(db.select({ id: lessons.id }).from(lessons).orderBy(lessons.date).all()).toEqual(before);
  });

  it("checks the conflict against the other slots, not against itself", () => {
    const { course } = setup();
    const a = created(course);
    const b = created(course, { weekday: 2 });
    expect(updateScheduleSlot(db, course, a.id, monday({ startTime: "08:30", endTime: "10:30" })).ok).toBe(true);
    const moved = updateScheduleSlot(db, course, b.id, monday({ startTime: "09:00", endTime: "11:00" }));
    expect(moved).toMatchObject({ ok: false, reason: "conflict", conflict: { id: a.id } });
    expect(db.select().from(scheduleSlots).where(eq(scheduleSlots.id, b.id)).get()?.weekday).toBe(2);
  });

  it("supports a schedule change: the old slot ends the day before, the new one starts on the date", () => {
    const { course } = setup();
    const old = created(course);
    expect(createScheduleSlot(db, course, monday({ validFrom: "2026-10-05", startTime: "09:00", endTime: "11:00" })).ok).toBe(false);
    expect(updateScheduleSlot(db, course, old.id, monday({ validUntil: "2026-10-04" })).ok).toBe(true);
    expect(createScheduleSlot(db, course, monday({ validFrom: "2026-10-05", startTime: "09:00", endTime: "11:00" })).ok).toBe(true);
    expect(db.select().from(lessons).all()).toHaveLength(18);
  });

  it("does not touch a slot of another course", () => {
    const { term, course } = setup();
    const physics = s.course(term.id, "Física");
    const slot = created(course);
    expect(updateScheduleSlot(db, physics, slot.id, monday({ weekday: 4 }))).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("updateHoliday", () => {
  it("brings back the lessons of the old date and removes the new one's", () => {
    const { term, course } = setup();
    createScheduleSlot(db, course, monday());
    const holiday = createHoliday(db, term.id, { title: "Feriado", date: "2026-09-07" });
    expect(updateHoliday(db, term.id, holiday.id, { title: "Finados", date: "2026-11-02" })).toBe(true);
    const dates = db.select({ date: lessons.date }).from(lessons).all().map((l) => l.date);
    expect(dates).toContain("2026-09-07");
    expect(dates).not.toContain("2026-11-02");
    expect(listTermHolidays(db, term.id)).toEqual([expect.objectContaining({ title: "Finados", date: "2026-11-02" })]);
  });

  it("does not edit a holiday of another term", () => {
    const { term } = setup();
    const other = s.term("2027/1", "2027-02-01", "2027-07-01");
    const holiday = createHoliday(db, term.id, { title: "Feriado", date: "2026-09-07" });
    expect(updateHoliday(db, other.id, holiday.id, { title: "x", date: "2027-03-01" })).toBe(false);
  });
});

describe("updateAssessment", () => {
  function created(course: { id: string; termId: string }, date: string | null = "2026-10-02") {
    const result = createAssessment(db, course, { name: "P1", kind: "exam", date, weight: 0.3 });
    if (!result.ok) throw new Error("expected ok");
    return result.value;
  }
  const eventOf = (id: string | null) => (id ? db.select().from(events).where(eq(events.id, id)).get() : undefined);

  it("updates the event: name, date and kind together", () => {
    const { course } = setup();
    const a = created(course);
    const result = updateAssessment(db, course, a.id, { name: "Projeto", kind: "assignment", date: "2026-10-09", weight: 0.4 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.value).toMatchObject({ kind: "assignment", weight: 0.4, eventId: a.eventId });
    expect(eventOf(a.eventId)).toMatchObject({ kind: "assignment", title: "Projeto", date: "2026-10-09" });
  });

  it("removes the event when the date is cleared, keeping the kind", () => {
    const { course } = setup();
    const a = created(course);
    const result = updateAssessment(db, course, a.id, { name: "P1", kind: "exam", date: null, weight: null });
    expect(result).toMatchObject({ ok: true, value: { kind: "exam", eventId: null, weight: null } });
    expect(db.select().from(events).all()).toEqual([]);
  });

  it("creates the event when a date appears", () => {
    const { course } = setup();
    const a = created(course, null);
    const result = updateAssessment(db, course, a.id, { name: "P1", kind: "assignment", date: "2026-11-06", weight: 0.3 });
    if (!result.ok) throw new Error("expected ok");
    expect(eventOf(result.value.eventId)).toMatchObject({ kind: "assignment", date: "2026-11-06", courseId: course.id });
  });

  it("refuses a name taken by another assessment and changes nothing", () => {
    const { course } = setup();
    const a = created(course);
    createAssessment(db, course, { name: "P2", kind: "exam", date: null, weight: null });
    expect(updateAssessment(db, course, a.id, { name: "p2", kind: "assignment", date: null, weight: null })).toEqual({
      ok: false,
      reason: "duplicate_name",
    });
    expect(db.select().from(assessments).where(eq(assessments.id, a.id)).get()).toMatchObject({ kind: "exam", eventId: a.eventId });
    expect(eventOf(a.eventId)).toMatchObject({ kind: "exam" });
  });

  it("does not edit an assessment of another course", () => {
    const { term, course } = setup();
    const physics = s.course(term.id, "Física");
    const a = created(course);
    expect(updateAssessment(db, physics, a.id, { name: "x", kind: "exam", date: null, weight: null })).toEqual({
      ok: false,
      reason: "not_found",
    });
  });
});

describe("listTermAgenda", () => {
  it("lists lessons with time and place, holidays and exams with their weight, only of the term", () => {
    const { term, course } = setup();
    createScheduleSlot(db, course, monday({ location: "Sala 12", validUntil: "2026-08-17" }));
    createHoliday(db, term.id, { title: "Independência", date: "2026-09-07" });
    createAssessment(db, course, { name: "P1", kind: "exam", date: "2026-10-02", weight: 0.3 });
    createAssessment(db, course, { name: "T1", kind: "assignment", date: null, weight: 0.2 });
    const other = s.term("2027/1", "2027-02-01", "2027-07-01");
    createHoliday(db, other.id, { title: "Carnaval", date: "2027-02-16" });

    const agenda = listTermAgenda(db, term.id);
    expect(agenda).toHaveLength(4);
    expect(agenda).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "lesson", date: "2026-08-10", startTime: "08:00", endTime: "10:00", location: "Sala 12", courseId: course.id }),
        expect.objectContaining({ type: "lesson", date: "2026-08-17" }),
        expect.objectContaining({ type: "holiday", date: "2026-09-07", title: "Independência" }),
        expect.objectContaining({ type: "event", kind: "exam", title: "P1", weight: 0.3, courseId: course.id }),
      ]),
    );
  });
});

describe("addHolidays", () => {
  it("adds the holidays and removes their lessons in the same step", () => {
    const { term, course } = setup();
    createScheduleSlot(db, course, monday());
    // 07/09 and 02/11 are Mondays; 12/10 too.
    const result = addHolidays(db, term.id, [
      { title: "Independência do Brasil", date: "2026-09-07" },
      { title: "Nossa Senhora Aparecida", date: "2026-10-12" },
      { title: "Finados", date: "2026-11-02" },
    ]);
    expect(result).toEqual({ added: 3, skipped: 0 });
    const dates = db.select({ date: lessons.date }).from(lessons).all().map((l) => l.date);
    expect(dates).toHaveLength(15);
    expect(dates).not.toContain("2026-10-12");
  });

  it("skips a date that already has a holiday, whatever its name", () => {
    const { term } = setup();
    createHoliday(db, term.id, { title: "Feriado da independência", date: "2026-09-07" });
    const result = addHolidays(db, term.id, [
      { title: "Independência do Brasil", date: "2026-09-07" },
      { title: "Finados", date: "2026-11-02" },
      { title: "Finados de novo", date: "2026-11-02" },
    ]);
    expect(result).toEqual({ added: 1, skipped: 2 });
    expect(listTermHolidays(db, term.id).map((h) => [h.date, h.title])).toEqual([
      ["2026-09-07", "Feriado da independência"],
      ["2026-11-02", "Finados"],
    ]);
  });

  it("saves nothing when one of them fails", () => {
    const { term } = setup();
    expect(() =>
      addHolidays(db, term.id, [
        { title: "Finados", date: "2026-11-02" },
        { title: "Errado", date: "02/11/2026" },
      ]),
    ).toThrow(/events_date_format/);
    expect(listTermHolidays(db, term.id)).toEqual([]);
  });
});

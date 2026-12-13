import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { nameFields } from "../../src/domain/name-key";
import type { Db } from "../../src/db/open";
import { assessments, courses, events, lessons, materials, scheduleSlots } from "../../src/db/schema";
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

describe("schedule_slots", () => {
  it("accepts a valid slot with location and validity", () => {
    const course = s.course(s.term().id);
    const slot = s.slot(course.id, {
      weekday: 7,
      startTime: "19:00",
      endTime: "22:30",
      location: "sala 12",
      validFrom: "2026-09-01",
      validUntil: "2026-09-01",
    });
    expect(slot).toMatchObject({ weekday: 7, location: "sala 12", validUntil: "2026-09-01" });
  });

  it.each([0, 8])("rejects weekday %i (ISO goes from 1 to 7)", (weekday) => {
    const course = s.course(s.term().id);
    expect(() => s.slot(course.id, { weekday })).toThrow(/schedule_slots_weekday_iso/);
  });

  it.each(["8:00", "24:00", "12:60", "08h00"])("rejects time %s", (startTime) => {
    const course = s.course(s.term().id);
    expect(() => s.slot(course.id, { startTime, endTime: "23:59" })).toThrow(/schedule_slots_times_format/);
  });

  it("rejects an end time that is not after the start", () => {
    const course = s.course(s.term().id);
    expect(() => s.slot(course.id, { startTime: "10:00", endTime: "10:00" })).toThrow(
      /schedule_slots_end_after_start/,
    );
  });

  it("rejects a validity that ends before it starts", () => {
    const course = s.course(s.term().id);
    expect(() => s.slot(course.id, { validFrom: "2026-10-05", validUntil: "2026-10-04" })).toThrow(
      /schedule_slots_valid_until_after_from/,
    );
  });

  it("rejects validity dates outside the YYYY-MM-DD shape", () => {
    const course = s.course(s.term().id);
    expect(() => s.slot(course.id, { validFrom: "05/10/2026" })).toThrow(/schedule_slots_valid_dates_format/);
  });

  it("keeps the source file, which must be of the same term as the course", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const course = s.course(term1.id);
    const print = s.material(term1.id);
    const otherPrint = s.material(term2.id);
    expect(s.slot(course.id, { sourceMaterialId: print.id }).sourceMaterialId).toBe(print.id);
    expect(() => s.slot(course.id, { sourceMaterialId: otherPrint.id })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects a course from another term", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const courseOfTerm2 = s.course(term2.id);
    expect(() => s.slot(courseOfTerm2.id, { termId: term1.id })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("blocks deleting a course that has a slot", () => {
    const term = s.term();
    const course = s.course(term.id);
    s.slot(course.id);
    expect(() => db.$client.prepare("DELETE FROM courses WHERE id = ?").run(course.id)).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });
});

describe("lessons", () => {
  it("rejects a lesson whose slot belongs to another course", () => {
    const term = s.term();
    const calculus = s.course(term.id, "Cálculo");
    const physics = s.course(term.id, "Física");
    const slot = s.slot(calculus.id);
    expect(() =>
      db.insert(lessons).values({ courseId: physics.id, slotId: slot.id, date: "2026-08-10" }).run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects the same slot twice on the same date", () => {
    const course = s.course(s.term().id);
    const slot = s.slot(course.id);
    db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date: "2026-08-10" }).run();
    expect(() =>
      db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date: "2026-08-10" }).run(),
    ).toThrow(/UNIQUE constraint failed/);
  });

  it("rejects a date outside the YYYY-MM-DD shape", () => {
    const course = s.course(s.term().id);
    const slot = s.slot(course.id);
    expect(() =>
      db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date: "2026-8-10" }).run(),
    ).toThrow(/lessons_date_format/);
  });

  it("blocks deleting a slot that still has lessons", () => {
    const course = s.course(s.term().id);
    const slot = s.slot(course.id);
    db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date: "2026-08-10" }).run();
    expect(() => db.delete(scheduleSlots).where(eq(scheduleSlots.id, slot.id)).run()).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });
});

describe("events", () => {
  it("accepts a holiday without course and an exam with course", () => {
    const term = s.term();
    const course = s.course(term.id);
    expect(s.holiday(term.id, "2026-09-07").courseId).toBeNull();
    const exam = db
      .insert(events)
      .values({ termId: term.id, courseId: course.id, kind: "exam", title: "P1", date: "2026-10-02" })
      .returning()
      .get();
    expect(exam.kind).toBe("exam");
  });

  it("rejects a holiday tied to a course", () => {
    const term = s.term();
    const course = s.course(term.id);
    expect(() =>
      db.insert(events).values({ termId: term.id, courseId: course.id, kind: "holiday", title: "x", date: "2026-09-07" }).run(),
    ).toThrow(/events_course_by_kind/);
  });

  it.each(["exam", "assignment"] as const)("rejects an %s without course", (kind) => {
    const term = s.term();
    expect(() => db.insert(events).values({ termId: term.id, kind, title: "P1", date: "2026-10-02" }).run()).toThrow(
      /events_course_by_kind/,
    );
  });

  it("accepts an 'other' event with or without course", () => {
    const term = s.term();
    const course = s.course(term.id);
    db.insert(events).values({ termId: term.id, kind: "other", title: "Semana acadêmica", date: "2026-10-20" }).run();
    db.insert(events).values({ termId: term.id, courseId: course.id, kind: "other", title: "Visita", date: "2026-10-21" }).run();
    expect(db.select().from(events).all()).toHaveLength(2);
  });

  it("rejects an unknown kind", () => {
    const term = s.term();
    expect(() =>
      db.$client
        .prepare("INSERT INTO events (id, term_id, kind, title, date, created_at) VALUES (?, ?, 'party', 'x', '2026-10-02', 0)")
        .run(crypto.randomUUID(), term.id),
    ).toThrow(/events_kind_known/);
  });

  it("rejects a course from another term", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const courseOfTerm2 = s.course(term2.id);
    expect(() =>
      db.insert(events).values({ termId: term1.id, courseId: courseOfTerm2.id, kind: "exam", title: "P1", date: "2026-10-02" }).run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("keeps the source file and page, and the file must be of the same term", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const course = s.course(term1.id);
    const plan = s.material(term1.id, course.id);
    const otherPlan = s.material(term2.id);
    const exam = db
      .insert(events)
      .values({ termId: term1.id, courseId: course.id, kind: "exam", title: "P1", date: "2026-10-02", sourceMaterialId: plan.id, sourcePage: 2 })
      .returning()
      .get();
    expect(exam).toMatchObject({ sourceMaterialId: plan.id, sourcePage: 2 });
    expect(() =>
      db.insert(events).values({ termId: term1.id, courseId: course.id, kind: "exam", title: "P2", date: "2026-11-06", sourceMaterialId: otherPlan.id }).run(),
    ).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects a page without a source file, or page zero", () => {
    const term = s.term();
    const course = s.course(term.id);
    const plan = s.material(term.id, course.id);
    const base = { termId: term.id, courseId: course.id, kind: "exam" as const, title: "P1", date: "2026-10-02" };
    expect(() => db.insert(events).values({ ...base, sourcePage: 2 }).run()).toThrow(/events_source_page/);
    expect(() => db.insert(events).values({ ...base, sourceMaterialId: plan.id, sourcePage: 0 }).run()).toThrow(
      /events_source_page/,
    );
  });

  it("blocks deleting a material used as a source", () => {
    const term = s.term();
    const course = s.course(term.id);
    const plan = s.material(term.id, course.id);
    db.insert(events).values({ termId: term.id, courseId: course.id, kind: "exam", title: "P1", date: "2026-10-02", sourceMaterialId: plan.id }).run();
    expect(() => db.delete(materials).where(eq(materials.id, plan.id)).run()).toThrow(/FOREIGN KEY constraint failed/);
  });
});

describe("assessments", () => {
  function exam(termId: string, courseId: string | null, title = "P1") {
    return db
      .insert(events)
      .values({ termId, courseId, kind: courseId ? "exam" : "other", title, date: "2026-10-02" })
      .returning()
      .get();
  }

  // The term comes from the course unless the test overrides it.
  function addAssessment(courseId: string, values: Partial<typeof assessments.$inferInsert> = {}) {
    const termId = db.select({ termId: courses.termId }).from(courses).where(eq(courses.id, courseId)).get()!.termId;
    return db
      .insert(assessments)
      .values({ termId, courseId, ...nameFields("P1"), kind: "exam", ...values })
      .returning()
      .get();
  }

  it("links an assessment to the exam event of the same course", () => {
    const term = s.term();
    const course = s.course(term.id);
    const event = exam(term.id, course.id);
    expect(addAssessment(course.id, { weight: 0.3, eventId: event.id })).toMatchObject({ weight: 0.3, eventId: event.id });
  });

  it("accepts an assessment without date (no event) and without weight", () => {
    const course = s.course(s.term().id);
    expect(addAssessment(course.id)).toMatchObject({ weight: null, eventId: null });
  });

  it("rejects an event of another course", () => {
    const term = s.term();
    const calculus = s.course(term.id, "Cálculo");
    const physics = s.course(term.id, "Física");
    const physicsExam = exam(term.id, physics.id);
    expect(() => addAssessment(calculus.id, { eventId: physicsExam.id })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects an event of another kind (an assignment pointing to an exam)", () => {
    const term = s.term();
    const course = s.course(term.id);
    const event = exam(term.id, course.id);
    expect(() => addAssessment(course.id, { kind: "assignment", eventId: event.id })).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });

  it.each(["holiday", "other"])("rejects kind %s", (kind) => {
    const course = s.course(s.term().id);
    expect(() => addAssessment(course.id, { kind: kind as "exam" })).toThrow(/assessments_kind_known/);
  });

  it("rejects an event without course (such as a term-wide 'other')", () => {
    const term = s.term();
    const course = s.course(term.id);
    const termWide = exam(term.id, null);
    expect(() => addAssessment(course.id, { eventId: termWide.id })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it("rejects two assessments on the same event", () => {
    const term = s.term();
    const course = s.course(term.id);
    const event = exam(term.id, course.id);
    addAssessment(course.id, { eventId: event.id });
    expect(() => addAssessment(course.id, { ...nameFields("P1 bis"), eventId: event.id })).toThrow(
      /UNIQUE constraint failed: assessments.event_id/,
    );
  });

  it("rejects a repeated name in the same course, ignoring case and spaces", () => {
    const course = s.course(s.term().id);
    addAssessment(course.id, nameFields("Trabalho 1"));
    expect(() => addAssessment(course.id, nameFields(" trabalho   1"))).toThrow(/UNIQUE constraint failed/);
  });

  it("keeps the source file, which must be of the same term as the course", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const course = s.course(term1.id);
    const plan = s.material(term1.id, course.id);
    const otherPlan = s.material(term2.id);
    expect(addAssessment(course.id, { sourceMaterialId: plan.id, sourcePage: 3 })).toMatchObject({
      sourceMaterialId: plan.id,
      sourcePage: 3,
    });
    expect(() => addAssessment(course.id, { ...nameFields("P2"), sourceMaterialId: otherPlan.id })).toThrow(
      /FOREIGN KEY constraint failed/,
    );
  });

  it("rejects a course from another term", () => {
    const term1 = s.term("2026/2");
    const term2 = s.term("2027/1", "2027-02-01", "2027-07-01");
    const courseOfTerm2 = s.course(term2.id);
    expect(() => addAssessment(courseOfTerm2.id, { termId: term1.id })).toThrow(/FOREIGN KEY constraint failed/);
  });

  it.each([0, -0.1, 1.01])("rejects weight %d (fraction above 0 and up to 1)", (weight) => {
    const course = s.course(s.term().id);
    expect(() => addAssessment(course.id, { weight })).toThrow(/assessments_weight_range/);
  });

  it("accepts weight 1 (a single assessment worth everything)", () => {
    const course = s.course(s.term().id);
    expect(addAssessment(course.id, { weight: 1 }).weight).toBe(1);
  });
});

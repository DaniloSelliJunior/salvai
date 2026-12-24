import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAiJob } from "@/db/ai-jobs";
import { createAssessment } from "@/db/calendar";
import { deleteCourse } from "@/db/course-edits";
import { findCourseGrades } from "@/db/grades";
import type { Db } from "@/db/open";
import { aiJobs, assessments, courses, events, lessons, scheduleSlots } from "@/db/schema";
import { buildScheduleDraft } from "@/domain/schedule-draft";
import type { AssessmentInput } from "@/domain/schemas";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";
import { confirmReading, discardReading, dismissFailedReading } from "@/services/confirm-reading";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
});
afterEach(() => ctx.cleanup());

function setup() {
  const s = seed(db);
  const term = s.term("2026/2", "2026-08-03", "2026-12-11");
  const calc = s.course(term.id, "Cálculo I");
  return { s, term, calc };
}

// A reading waiting for review, with the draft the processor would save.
function awaiting(materialId: string, flow: "schedule" | "syllabus", draft: unknown) {
  const job = createAiJob(db, materialId, flow);
  db.update(aiJobs).set({ status: "awaiting_review", draft }).where(eq(aiJobs.id, job.id)).run();
  return job.id;
}

const jobStatus = (id: string) => db.select().from(aiJobs).where(eq(aiJobs.id, id)).get()!.status;
const count = (table: typeof assessments | typeof events | typeof scheduleSlots | typeof courses | typeof lessons) =>
  db.select().from(table).all().length;

function syllabusJob(workloadText: string | null = null, gradingRule: { text: string; page: number | null } | null = null) {
  const { s, term, calc } = setup();
  const material = s.material(term.id, calc.id);
  const draft = buildSyllabusDraft(
    { courseName: "Cálculo I", professor: null, workloadText, workloadPage: null, assessments: [], gradingRule, absenceLimit: null, rule: null, contradictions: [] },
    { term, courses: [calc], materialCourseId: calc.id },
  );
  return { s, term, calc, material, jobId: awaiting(material.id, "syllabus", draft) };
}

const p1 = { name: "P1", kind: "exam", date: "2026-10-02", weight: "30", page: 2 };
const t1 = { name: "T1", kind: "assignment", date: "", weight: "", page: null };

describe("confirmReading: syllabus", () => {
  it("saves the assessments, the event only when dated, the source, and completes the reading", () => {
    const { s, calc, material, jobId } = syllabusJob();
    const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1, t1] });
    expect(result).toEqual({ ok: true, flow: "syllabus", termId: calc.termId, courseId: calc.id, count: 2, updated: 0, workloadSaved: false, courseDataSaved: false, ruleSaved: false });

    const saved = db.select().from(assessments).all();
    expect(saved.map((a) => [a.name, a.kind, a.weight, a.sourceMaterialId, a.sourcePage])).toEqual([
      ["P1", "exam", 0.3, material.id, 2],
      ["T1", "assignment", null, material.id, null],
    ]);
    expect(db.select().from(events).all().map((e) => [e.kind, e.title, e.date, e.sourcePage])).toEqual([
      ["exam", "P1", "2026-10-02", 2],
    ]);
    expect(jobStatus(jobId)).toBe("completed");
  });

  describe("professor and minimum attendance", () => {
    const data = (id: string) => {
      const { professor, minimumAttendance } = db.select().from(courses).where(eq(courses.id, id)).get()!;
      return [professor, minimumAttendance];
    };
    const typed = (value: string, resolution: "keep" | "plan" | null = null) => ({ value, resolution });
    const has = (id: string, professor: string | null, minimumAttendance: number | null) =>
      db.update(courses).set({ professor, minimumAttendance }).where(eq(courses.id, id)).run();

    it("fills an empty course, alone or with the items, and completes the reading", () => {
      const { s, calc, jobId } = syllabusJob();
      expect(
        confirmReading(db, s.userId, jobId, { courseId: calc.id, professor: typed(" Ana Exemplo "), minimumAttendance: typed("75"), items: [] }),
      ).toMatchObject({ ok: true, count: 0, courseDataSaved: true, workloadSaved: false });
      expect(data(calc.id)).toEqual(["Ana Exemplo", 0.75]);
      expect(jobStatus(jobId)).toBe("completed");
    });

    it("an empty or equal value changes nothing, and alone is nothing to save", () => {
      const { s, calc, jobId } = syllabusJob();
      has(calc.id, "Ana Exemplo", 0.75);
      const equal = { courseId: calc.id, professor: typed("ANA  exemplo"), minimumAttendance: typed("75,0") };
      expect(confirmReading(db, s.userId, jobId, { ...equal, items: [] })).toMatchObject({
        ok: false,
        form: "Não há nada para salvar. Descarte a leitura.",
      });
      expect(confirmReading(db, s.userId, jobId, { ...equal, minimumAttendance: typed(""), items: [p1] })).toMatchObject({
        ok: true,
        courseDataSaved: false,
      });
      expect(data(calc.id)).toEqual(["Ana Exemplo", 0.75]);
    });

    // The course may have changed in another tab: the database decides.
    it("refuses a different value without a choice, and saves nothing at all", () => {
      const { s, calc, jobId } = syllabusJob();
      has(calc.id, "Ana Exemplo", 0.7);
      const send = (professor: object, minimumAttendance: object) =>
        confirmReading(db, s.userId, jobId, { courseId: calc.id, professor, minimumAttendance, items: [p1] });
      expect(send(typed("Bia Teste"), typed(""))).toMatchObject({ ok: false, form: "Escolha manter ou usar o do plano em Professor(a)." });
      expect(send(typed(""), typed("75"))).toMatchObject({ ok: false, form: "Escolha manter ou usar o do plano em Presença mínima." });
      expect([data(calc.id), count(assessments), jobStatus(jobId)]).toEqual([["Ana Exemplo", 0.7], 0, "awaiting_review"]);

      expect(send(typed("Bia Teste", "keep"), typed("75", "plan"))).toMatchObject({ ok: true, courseDataSaved: true });
      expect(data(calc.id)).toEqual(["Ana Exemplo", 0.75]);
    });

    it.each([
      ["professor", { professor: typed("x".repeat(81)) }, "80 caracteres"],
      ["minimumAttendance", { minimumAttendance: typed("120") }, "presença mínima"],
    ])("refuses an invalid %s", (_, fields, message) => {
      const { s, calc, jobId } = syllabusJob();
      const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, ...fields, items: [p1] });
      expect(result).toMatchObject({ ok: false, reason: "invalid", form: expect.stringContaining(message) });
      expect([data(calc.id), count(assessments)]).toEqual([[null, null], 0]);
    });

    it("the rule may ask for the minimum attendance saved with it", () => {
      const { s, calc, jobId } = syllabusJob();
      const rule = {
        rule: {
          version: 1,
          scale: 10,
          passingGrade: 6,
          components: [{ id: "a", name: "P1", weight: 1 }],
          complementary: { ifAverageBetween: [3, 5.99], minimumAttendance: 0.75, onPass: { setAverageTo: 6 }, onFail: "keep" },
          customFormula: null,
        },
        links: { leafLinks: { a: "new:0" }, substituteAssessmentId: null, complementaryAssessmentId: null },
        replaces: false,
      };
      const payload = { courseId: calc.id, items: [p1], rule };
      // Without it, the whole confirmation is undone.
      expect(confirmReading(db, s.userId, jobId, payload).ok).toBe(false);
      expect(count(assessments)).toBe(0);
      expect(confirmReading(db, s.userId, jobId, { ...payload, minimumAttendance: typed("75") })).toMatchObject({
        ok: true,
        courseDataSaved: true,
        ruleSaved: true,
      });
    });
  });

  describe("workload read from the plan", () => {
    const workload = (id: string) => db.select().from(courses).where(eq(courses.id, id)).get()!.workloadHours;

    it("fills the course when it has none, with what the student left in the field", () => {
      const { s, calc, jobId } = syllabusJob("60 horas-aula");
      confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "72", items: [p1] });
      expect(workload(calc.id)).toBe(72);
    });

    it("never overwrites what the course already has", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      db.update(courses).set({ workloadHours: 72 }).where(eq(courses.id, calc.id)).run();
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: [p1] }).ok).toBe(true);
      expect(workload(calc.id)).toBe(72);
    });

    it("goes to the course chosen in the review, and only to it", () => {
      const { s, term, calc, jobId } = syllabusJob("60 h");
      const other = s.course(term.id, "Física");
      confirmReading(db, s.userId, jobId, { courseId: other.id, workload: "60", items: [p1] });
      expect([workload(calc.id), workload(other.id)]).toEqual([null, 60]);
    });

    it("stays empty when the student clears the field, even if the plan had one", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "", items: [p1] }).ok).toBe(true);
      expect(workload(calc.id)).toBeNull();
    });

    it.each(["60,5", "0", "abc", "99999"])("refuses %j and saves nothing at all", (text) => {
      const { s, calc, jobId } = syllabusJob("60 h");
      const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: text, items: [p1] });
      expect(result).toMatchObject({ ok: false, reason: "invalid", form: expect.stringContaining("carga horária") });
      expect([workload(calc.id), count(assessments), jobStatus(jobId)]).toEqual([null, 0, "awaiting_review"]);
    });

    it("is saved alone, with no items, and completes the reading", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: [] })).toMatchObject({
        ok: true,
        count: 0,
        updated: 0,
        workloadSaved: true,
      });
      expect([workload(calc.id), count(assessments), jobStatus(jobId)]).toEqual([60, 0, "completed"]);
    });

    it.each([
      ["the field is empty", "", null],
      ["the course already has one", "60", 72],
    ])("with no items, refuses when %s: nothing to save", (_, text, has) => {
      const { s, calc, jobId } = syllabusJob("60 h");
      db.update(courses).set({ workloadHours: has }).where(eq(courses.id, calc.id)).run();
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: text, items: [] })).toEqual({
        ok: false,
        reason: "invalid",
        form: "Não há nada para salvar. Descarte a leitura.",
        items: {},
      });
      expect([workload(calc.id), jobStatus(jobId)]).toEqual([has, "awaiting_review"]);
    });

    it("with no items, still refuses what is not whole hours", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60,5", items: [] })).toMatchObject({
        reason: "invalid",
        form: expect.stringContaining("carga horária"),
      });
      expect(jobStatus(jobId)).toBe("awaiting_review");
    });

    it("goes along with the items, and says so; more than 100 items are refused", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      const many = Array.from({ length: 101 }, (_, index) => ({ ...t1, name: `T${index}` }));
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: many }).ok).toBe(false);
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: [p1] })).toMatchObject({
        count: 1,
        workloadSaved: true,
      });
    });

    it("is not saved by a refused confirmation nor by a discarded reading", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      const payload = { courseId: calc.id, workload: "60", items: [{ ...p1, date: "2026-02-31" }] };
      expect(confirmReading(db, s.userId, jobId, payload).ok).toBe(false);
      discardReading(db, s.userId, jobId);
      expect(workload(calc.id)).toBeNull();
    });
  });

  describe("the rule copied from the plan", () => {
    const RULE = { text: "MF = 0,3 P1 + 0,7 P2", page: 3 };
    const planRule = (userId: string, courseId: string) => findCourseGrades(db, userId, courseId)!.planRule;

    it("is found when only the workload was saved", () => {
      const { s, calc, material, jobId } = syllabusJob("60 h", RULE);
      confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: [] });
      expect(planRule(s.userId, calc.id)).toEqual({ ...RULE, materialId: material.id });
    });

    it("is found when every assessment was already there, typed by hand", () => {
      const { s, term, calc, material, jobId } = syllabusJob(null, RULE);
      createAssessment(db, { id: calc.id, termId: term.id }, { name: "P1", kind: "exam", date: "2026-10-02", weight: null });
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] })).toMatchObject({ count: 0, updated: 1 });
      expect(planRule(s.userId, calc.id)).toEqual({ ...RULE, materialId: material.id });
    });

    it("stays when the assessments that came from the plan are removed", () => {
      const { s, calc, jobId } = syllabusJob(null, RULE);
      confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] });
      db.delete(assessments).run();
      expect(planRule(s.userId, calc.id)).toMatchObject(RULE);
    });

    it("belongs to the course chosen in the review, not to the one of the file", () => {
      const { s, term, calc, jobId } = syllabusJob("60 h", RULE);
      const other = s.course(term.id, "Física");
      confirmReading(db, s.userId, jobId, { courseId: other.id, workload: "60", items: [] });
      expect(planRule(s.userId, calc.id)).toBeNull();
      expect(planRule(s.userId, other.id)).toMatchObject(RULE);
    });

    it("is the one of the last plan confirmed", () => {
      const { s, term, calc, jobId } = syllabusJob("60 h", RULE);
      confirmReading(db, s.userId, jobId, { courseId: calc.id, workload: "60", items: [] });
      db.update(aiJobs).set({ updatedAt: new Date(1000) }).where(eq(aiJobs.id, jobId)).run();
      const draft = { ...(db.select().from(aiJobs).get()!.draft as object), gradingRule: { text: "MF = P1", page: 1 } };
      const second = awaiting(s.material(term.id, calc.id).id, "syllabus", draft);
      confirmReading(db, s.userId, second, { courseId: calc.id, items: [p1] });
      expect(planRule(s.userId, calc.id)).toMatchObject({ text: "MF = P1" });
    });
  });

  it("is idempotent: a second confirmation saves nothing", () => {
    const { s, calc, jobId } = syllabusJob();
    confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] });
    expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] })).toEqual({
      ok: false,
      reason: "not_awaiting",
    });
    expect(count(assessments)).toBe(1);
  });

  it("refuses an invalid date or one outside the term, per item, and saves nothing at all", () => {
    const { s, calc, jobId } = syllabusJob();
    const result = confirmReading(db, s.userId, jobId, {
      courseId: calc.id,
      items: [p1, { ...t1, date: "2026-02-31" }, { ...t1, name: "T2", date: "2027-03-01" }],
    });
    expect(result).toEqual({
      ok: false,
      reason: "invalid",
      form: null,
      items: {
        1: "Informe uma data de avaliação válida.",
        2: "Escolha uma data dentro do semestre (03/08/2026 a 11/12/2026).",
      },
    });
    expect(count(assessments)).toBe(0);
    expect(count(events)).toBe(0);
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });

  it("refuses two items with the same name, compared like the manual entry", () => {
    const { s, calc, jobId } = syllabusJob();
    const result = confirmReading(db, s.userId, jobId, {
      courseId: calc.id,
      items: [p1, { ...t1, name: "Trabalho Final" }, { ...t1, name: "trabalho  final" }],
    });
    expect(result).toMatchObject({
      reason: "invalid",
      items: { 2: 'Há outra avaliação chamada "trabalho  final" nesta leitura.' },
    });
    expect(count(assessments)).toBe(0);
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });

  describe("an assessment the course already has", () => {
    // Everything the reading must never touch is filled.
    const personal = { grade: 7.5, maxGrade: 10, missed: true, role: "regular" as const, ruleKey: "p1" };
    function existing(calc: { id: string; termId: string }, input: Partial<AssessmentInput> = {}) {
      const created = createAssessment(db, calc, { name: "p1", kind: "exam", date: null, weight: 0.3, ...input });
      if (!created.ok) throw new Error("expected ok");
      db.update(assessments).set(personal).where(eq(assessments.id, created.value.id)).run();
      return created.value;
    }
    const saved = (id: string) => db.select().from(assessments).where(eq(assessments.id, id)).get()!;
    const eventOf = (id: string) => db.select().from(events).where(eq(events.id, saved(id).eventId!)).get()!;
    const everything = () => [db.select().from(assessments).all(), db.select().from(events).all(), db.select().from(courses).all()];

    it("fills the empty date: event created, source written, and the rest untouched", () => {
      const { s, calc, material, jobId } = syllabusJob();
      const before = existing(calc);
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] })).toMatchObject({ ok: true, count: 0, updated: 1 });
      expect(saved(before.id)).toEqual({
        ...before,
        ...personal,
        eventId: expect.any(String),
        sourceMaterialId: material.id,
        sourcePage: 2,
      });
      expect(eventOf(before.id)).toMatchObject({ title: "p1", kind: "exam", date: "2026-10-02", sourceMaterialId: material.id, sourcePage: 2 });
      expect(jobStatus(jobId)).toBe("completed");
    });

    it("'plan' replaces the date and moves the same event", () => {
      const { s, calc, material, jobId } = syllabusJob();
      const before = existing(calc, { date: "2026-09-25" });
      confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, resolution: "plan" }] });
      expect(saved(before.id)).toMatchObject({ ...personal, name: "p1", eventId: before.eventId, sourceMaterialId: material.id });
      expect(eventOf(before.id)).toMatchObject({ id: before.eventId, date: "2026-10-02", sourceMaterialId: material.id, sourcePage: 2 });
      expect(count(events)).toBe(1);
    });

    it("'plan' changes the kind of the assessment and of its event", () => {
      const { s, calc, jobId } = syllabusJob();
      const before = existing(calc, { date: "2026-10-02" });
      confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, kind: "assignment", resolution: "plan" }] });
      expect([saved(before.id).kind, eventOf(before.id).kind, eventOf(before.id).id]).toEqual(["assignment", "assignment", before.eventId]);
    });

    it("'keep' changes nothing when nothing was empty, and the reading completes", () => {
      const { s, calc, jobId } = syllabusJob();
      existing(calc, { date: "2026-09-25", weight: 0.4 });
      const before = everything();
      const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, resolution: "keep" }] });
      expect(result).toMatchObject({ ok: true, count: 0, updated: 0 });
      expect(everything()).toEqual(before);
      expect(jobStatus(jobId)).toBe("completed");
    });

    it("'keep' still fills what was empty; a weight alone does not change the source", () => {
      const { s, calc, jobId } = syllabusJob();
      const before = existing(calc, { date: "2026-09-25", weight: null });
      const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, resolution: "keep" }] });
      expect(result).toMatchObject({ ok: true, updated: 1 });
      expect(saved(before.id)).toEqual({ ...before, ...personal, weight: 0.3 });
      expect(eventOf(before.id)).toMatchObject({ date: "2026-09-25", sourceMaterialId: null });
    });

    it.each([{}, { resolution: null }, { resolution: "both" }])("refuses a conflict without a valid choice (%j), saving nothing", (choice) => {
      const { s, calc, jobId } = syllabusJob("60 h");
      existing(calc, { date: "2026-09-25" });
      const before = everything();
      const result = confirmReading(db, s.userId, jobId, {
        courseId: calc.id,
        workload: "60",
        items: [t1, { ...p1, ...choice }],
      });
      expect(result).toEqual({ ok: false, reason: "invalid", form: null, items: { 1: "Escolha manter ou usar o do plano em p1." } });
      expect(everything()).toEqual(before);
      expect(jobStatus(jobId)).toBe("awaiting_review");
    });

    it("an equal item changes nothing, whatever the browser says", () => {
      const { s, calc, jobId } = syllabusJob();
      existing(calc, { date: "2026-10-02" });
      const before = everything();
      const result = confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, resolution: "plan" }] });
      expect(result).toMatchObject({ ok: true, count: 0, updated: 0 });
      expect(everything()).toEqual(before);
    });

    it("an empty date or weight never erases what is there", () => {
      const { s, calc, jobId } = syllabusJob();
      existing(calc, { date: "2026-10-02" });
      const before = everything();
      confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [{ ...p1, date: "", weight: "", resolution: "plan" }] });
      expect(everything()).toEqual(before);
    });

    it("only looks at the chosen course: the same name in another course or term is a new assessment", () => {
      const { s, term, calc, jobId } = syllabusJob();
      const physics = existing(s.course(term.id, "Física"));
      const old = existing(s.course(s.term("2026/1", "2026-02-01", "2026-07-01").id, "Cálculo I"));
      const before = [saved(physics.id), saved(old.id)];
      expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] })).toMatchObject({ count: 1, updated: 0 });
      expect([saved(physics.id), saved(old.id)]).toEqual(before);
    });

    it("updates and creates in the same reading, and a second confirmation does nothing", () => {
      const { s, calc, jobId } = syllabusJob();
      existing(calc);
      const payload = { courseId: calc.id, items: [p1, t1] };
      expect(confirmReading(db, s.userId, jobId, payload)).toMatchObject({ ok: true, count: 1, updated: 1 });
      const after = everything();
      expect(confirmReading(db, s.userId, jobId, payload)).toEqual({ ok: false, reason: "not_awaiting" });
      expect(everything()).toEqual(after);
      expect(count(assessments)).toBe(2);
    });

    it("rolls the update back when a later item fails", () => {
      const { s, calc, jobId } = syllabusJob();
      existing(calc);
      const before = everything();
      db.$client.exec(`
        CREATE TRIGGER fail_new BEFORE INSERT ON assessments
        WHEN NEW.name = 'T1' BEGIN SELECT RAISE(ABORT, 'falha simulada'); END;
      `);
      expect(() => confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1, t1] })).toThrow(/falha simulada/);
      expect(everything()).toEqual(before);
      expect(jobStatus(jobId)).toBe("awaiting_review");
    });
  });

  it("refuses a course from another term or one that does not exist", () => {
    const { s, jobId } = syllabusJob();
    const other = s.course(s.term("2027/1", "2027-02-01", "2027-07-01").id, "Física");
    for (const courseId of [other.id, "33333333-3333-4333-8333-333333333333"]) {
      expect(confirmReading(db, s.userId, jobId, { courseId, items: [p1] })).toMatchObject({
        reason: "invalid",
        form: "Escolha uma disciplina deste semestre.",
      });
    }
    expect(count(assessments)).toBe(0);
  });

  it("rolls everything back when a write fails in the middle", () => {
    const { s, calc, jobId } = syllabusJob();
    db.$client.exec(`
      CREATE TRIGGER fail_second BEFORE INSERT ON assessments
      WHEN NEW.name = 'T1' BEGIN SELECT RAISE(ABORT, 'falha simulada'); END;
    `);
    expect(() => confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1, t1] })).toThrow(/falha simulada/);
    expect(count(assessments)).toBe(0);
    expect(count(events)).toBe(0);
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });

  it("does not show someone else's reading, nor read a broken payload", () => {
    const { s, jobId } = syllabusJob();
    expect(confirmReading(db, "44444444-4444-4444-8444-444444444444", jobId, {})).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(confirmReading(db, s.userId, jobId, { items: "x" })).toMatchObject({ reason: "invalid" });
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });
});

function scheduleJob(read: Record<string, unknown>[] = []) {
  const { s, term, calc } = setup();
  const material = s.material(term.id);
  const draft = buildScheduleDraft(
    {
      slots: read.map((fields) => ({
        courseName: "Física",
        weekday: 1,
        startTime: "08:00",
        endTime: "10:00",
        location: null,
        professor: "Rui",
        page: null,
        ...fields,
      })),
    },
    { term, courses: [calc], existingSlots: [] },
  );
  return { s, term, calc, material, jobId: awaiting(material.id, "schedule", draft) };
}

const slot = (fields: Record<string, unknown>) => ({
  courseId: null,
  newCourse: null,
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: "",
  ...fields,
});

describe("confirmReading: schedule", () => {
  it("creates the new course, saves the slots with their source, generates the lessons and completes", () => {
    const { s, calc, material, jobId } = scheduleJob([{}]);
    const result = confirmReading(db, s.userId, jobId, {
      links: { fisica: "new" },
      items: [slot({ newCourse: "fisica", location: "Lab 3" }), slot({ courseId: calc.id, weekday: 2 })],
    });
    expect(result).toMatchObject({ ok: true, flow: "schedule", count: 2 });

    const fisica = db.select().from(courses).where(eq(courses.nameKey, "fisica")).get()!;
    expect(fisica).toMatchObject({ name: "Física", professor: "Rui" });
    const slots = db.select().from(scheduleSlots).all();
    expect(slots.map((row) => [row.courseId, row.weekday, row.location, row.sourceMaterialId])).toEqual([
      [fisica.id, 1, "Lab 3", material.id],
      [calc.id, 2, null, material.id],
    ]);
    expect(count(lessons)).toBeGreaterThan(30);
    expect(jobStatus(jobId)).toBe("completed");
  });

  it("links a proposed course to an existing one instead of creating it", () => {
    const { s, calc, jobId } = scheduleJob([{}]);
    confirmReading(db, s.userId, jobId, { links: { fisica: calc.id }, items: [slot({ newCourse: "fisica" })] });
    expect(count(courses)).toBe(1);
    expect(db.select().from(scheduleSlots).get()!.courseId).toBe(calc.id);
  });

  it("refuses a conflict with a slot already saved and between two slots sent", () => {
    const { s, calc, jobId } = scheduleJob([{}]);
    s.slot(calc.id, { weekday: 3, startTime: "08:00", endTime: "10:00" });
    const result = confirmReading(db, s.userId, jobId, {
      links: {},
      items: [
        slot({ courseId: calc.id, weekday: 3, startTime: "09:00", endTime: "11:00" }),
        slot({ courseId: calc.id }),
        slot({ courseId: calc.id, startTime: "09:30", endTime: "10:30" }),
      ],
    });
    expect(result).toEqual({
      ok: false,
      reason: "invalid",
      form: null,
      items: {
        0: "Conflita com um horário já cadastrado: quarta, 08:00–10:00, o semestre inteiro.",
        1: "Conflita com outro horário lido neste arquivo (item 3): segunda, 09:30–10:30, o semestre inteiro.",
        2: "Conflita com outro horário lido neste arquivo (item 2): segunda, 08:00–10:00, o semestre inteiro.",
      },
    });
    expect(count(scheduleSlots)).toBe(1);
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });

  it("refuses an invalid time per item", () => {
    const { s, calc, jobId } = scheduleJob();
    const result = confirmReading(db, s.userId, jobId, {
      links: {},
      items: [slot({ courseId: calc.id, endTime: "07:00" }), slot({ courseId: calc.id, weekday: 2, startTime: "8h" })],
    });
    expect(result).toMatchObject({
      items: { 0: "A aula precisa terminar depois de começar.", 1: "Informe a hora de início (HH:MM)." },
    });
  });

  it("refuses a linked course that does not exist or is not of the term, saving nothing", () => {
    const { s, jobId } = scheduleJob([{}]);
    const other = s.course(s.term("2027/1", "2027-02-01", "2027-07-01").id, "Física");
    expect(
      confirmReading(db, s.userId, jobId, { links: { fisica: other.id }, items: [slot({ newCourse: "fisica" })] }),
    ).toMatchObject({ reason: "invalid", form: "Uma disciplina escolhida não é deste semestre. Recarregue a página." });
    expect(
      confirmReading(db, s.userId, jobId, { links: {}, items: [slot({ courseId: other.id })] }),
    ).toMatchObject({ reason: "invalid", items: { 0: "Disciplina não encontrada neste semestre." } });
    // A course the draft never proposed cannot be created from the browser.
    expect(
      confirmReading(db, s.userId, jobId, { links: { quimica: "new" }, items: [slot({ newCourse: "quimica" })] }),
    ).toMatchObject({ reason: "invalid" });
    expect(count(scheduleSlots)).toBe(0);
    expect(count(courses)).toBe(2);
  });

  it("refuses to create a course the term got meanwhile, saying to link it", () => {
    const { s, term, jobId } = scheduleJob([{}]);
    s.course(term.id, "FÍSICA");
    expect(
      confirmReading(db, s.userId, jobId, { links: { fisica: "new" }, items: [slot({ newCourse: "fisica" })] }),
    ).toMatchObject({
      reason: "invalid",
      form: 'O semestre já tem a disciplina "FÍSICA". Em "É uma que você já tem?", escolha "Ligar a FÍSICA".',
    });
    expect(count(scheduleSlots)).toBe(0);
  });
});

describe("discardReading", () => {
  it("closes the reading, saves nothing and keeps the file", () => {
    const { s, calc, material, jobId } = syllabusJob();
    expect(discardReading(db, s.userId, jobId)).toMatchObject({ ok: true, material: { id: material.id } });
    expect(jobStatus(jobId)).toBe("discarded");
    expect(count(assessments)).toBe(0);
    expect(confirmReading(db, s.userId, jobId, { courseId: calc.id, items: [p1] })).toEqual({
      ok: false,
      reason: "not_awaiting",
    });
    expect(discardReading(db, s.userId, jobId)).toEqual({ ok: false, reason: "not_awaiting" });
  });
});

describe("dismissFailedReading", () => {
  it("turns a failed reading into discarded, keeping the file and saving nothing", () => {
    const { s, term, calc } = setup();
    const material = s.material(term.id, calc.id);
    const job = createAiJob(db, material.id, "schedule");
    db.update(aiJobs)
      .set({ status: "failed", errorKind: "permanent", error: "A leitura por IA ainda não está configurada." })
      .where(eq(aiJobs.id, job.id))
      .run();

    expect(dismissFailedReading(db, s.userId, job.id)).toMatchObject({ ok: true, material: { id: material.id } });
    expect(jobStatus(job.id)).toBe("discarded");
    expect(count(scheduleSlots)).toBe(0);
    expect(dismissFailedReading(db, s.userId, job.id)).toEqual({ ok: false, reason: "not_failed" });
  });

  it("does not touch a reading that did not fail, nor someone else's", () => {
    const { s, jobId } = syllabusJob();
    expect(dismissFailedReading(db, s.userId, jobId)).toEqual({ ok: false, reason: "not_failed" });
    expect(jobStatus(jobId)).toBe("awaiting_review");
    expect(dismissFailedReading(db, crypto.randomUUID(), jobId)).toEqual({ ok: false, reason: "not_found" });
  });
});

it("schedule: a course deleted while the reading waited is created again", () => {
  const { s, calc, jobId } = scheduleJob([{ courseName: "Cálculo I" }]);
  expect(deleteCourse(db, s.userId, calc.id)).toBe(calc.termId);
  const sent = { links: { "calculo i": "new" }, items: [slot({ newCourse: "calculo i" })] };
  expect(confirmReading(db, s.userId, jobId, sent)).toMatchObject({ ok: true, count: 1 });
  expect(db.select().from(courses).all()).toMatchObject([{ name: "Cálculo I", professor: "Rui" }]);
});

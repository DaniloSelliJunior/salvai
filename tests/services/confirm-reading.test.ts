import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAiJob } from "@/db/ai-jobs";
import type { Db } from "@/db/open";
import { aiJobs, assessments, courses, events, lessons, scheduleSlots } from "@/db/schema";
import { buildScheduleDraft } from "@/domain/schedule-draft";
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

function syllabusJob(workloadText: string | null = null) {
  const { s, term, calc } = setup();
  const material = s.material(term.id, calc.id);
  const draft = buildSyllabusDraft(
    { courseName: "Cálculo I", professor: null, workloadText, workloadPage: null, assessments: [], gradingRule: null, absenceLimit: null },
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
    expect(result).toEqual({ ok: true, flow: "syllabus", termId: calc.termId, courseId: calc.id, count: 2 });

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

    it("is not saved by a refused confirmation nor by a discarded reading", () => {
      const { s, calc, jobId } = syllabusJob("60 h");
      const payload = { courseId: calc.id, workload: "60", items: [{ ...p1, date: "2026-02-31" }] };
      expect(confirmReading(db, s.userId, jobId, payload).ok).toBe(false);
      discardReading(db, s.userId, jobId);
      expect(workload(calc.id)).toBeNull();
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

  it("compares names without case, accents or extra spaces, like the manual entry", () => {
    const { s, calc, term, jobId } = syllabusJob();
    db.insert(assessments)
      .values({ termId: term.id, courseId: calc.id, name: "Prova Única", nameKey: "prova unica", kind: "exam" })
      .run();
    const result = confirmReading(db, s.userId, jobId, {
      courseId: calc.id,
      items: [{ ...p1, name: "PROVA  UNICA" }, { ...t1, name: "Trabalho Final" }, { ...t1, name: "trabalho final" }],
    });
    expect(result).toMatchObject({
      reason: "invalid",
      items: {
        0: 'A disciplina já tem uma avaliação chamada "PROVA  UNICA".',
        2: 'Há outra avaliação chamada "trabalho final" nesta leitura.',
      },
    });
    expect(count(assessments)).toBe(1);
    expect(jobStatus(jobId)).toBe("awaiting_review");
  });

  it("refuses a name the course already has, and a repeated one", () => {
    const { s, calc, term, jobId } = syllabusJob();
    db.insert(assessments)
      .values({ termId: term.id, courseId: calc.id, name: "P1", nameKey: "p1", kind: "exam" })
      .run();
    const result = confirmReading(db, s.userId, jobId, {
      courseId: calc.id,
      items: [p1, { ...t1 }, { ...t1, name: " t1" }],
    });
    expect(result).toMatchObject({
      reason: "invalid",
      items: {
        0: 'A disciplina já tem uma avaliação chamada "P1".',
        2: 'Há outra avaliação chamada "t1" nesta leitura.',
      },
    });
    expect(count(assessments)).toBe(1);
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

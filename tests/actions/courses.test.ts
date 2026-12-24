import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteCourseAction, updateCourseAction } from "@/actions/courses";
import { createAssessment, createScheduleSlot } from "@/db/calendar";
import { courseContents } from "@/db/course-edits";
import type { Db } from "@/db/open";
import { aiJobs, assessments, courses, events, lessons, materials, scheduleSlots, terms, users } from "@/db/schema";
import { LocalFileStorage } from "@/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// As in Next, redirect() never returns.
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
let term: ReturnType<ReturnType<typeof seed>["term"]>;
let course: ReturnType<ReturnType<typeof seed>["course"]>;
let other: typeof course;
const NOT_FOUND = { errors: { form: "Não encontrado. Recarregue a página." } };
const TABLES = [assessments, events, lessons, scheduleSlots, materials, aiJobs, courses];
const all = () => TABLES.map((table) => ctx.db.select().from(table).all());

// Two courses with one of each thing.
function fill(target: typeof course) {
  const slot = { weekday: 1, startTime: "08:00", endTime: "10:00", location: null, validFrom: null, validUntil: null };
  createAssessment(ctx.db, target, { name: "P1", kind: "exam", date: "2026-10-02", weight: 0.4 });
  createAssessment(ctx.db, target, { name: "P2", kind: "exam", date: null, weight: 0.6 });
  createScheduleSlot(ctx.db, target, slot);
  const file = s.material(term.id, target.id);
  ctx.db.insert(aiJobs).values({ materialId: file.id, flow: "syllabus", status: "completed" }).run();
  return file;
}

beforeEach(() => {
  ctx = createTestDb();
  shared.db = ctx.db;
  s = seed(ctx.db);
  term = s.term();
  course = s.course(term.id);
  other = s.course(term.id, "Física");
  s.holiday(term.id, "2026-09-07");
});
afterEach(() => ctx.cleanup());

const giveAway = () => {
  const colleague = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
  ctx.db.update(terms).set({ userId: colleague }).run();
};
const save = (name: string, professor: string) => {
  const form = new FormData();
  form.set("name", name);
  form.set("professor", professor);
  return updateCourseAction(course.id, { errors: {} }, form);
};
const row = () => ctx.db.select().from(courses).where(eq(courses.id, course.id)).get();

describe("updateCourseAction", () => {
  it("saves the name and the professor, and an empty professor clears it", async () => {
    expect(await save(" Cálculo  II ", "Ana")).toEqual({ errors: {}, done: true });
    expect(row()).toEqual({ ...course, name: "Cálculo  II", nameKey: "calculo ii", professor: "Ana" });
    await save("Cálculo II", " ");
    expect(row()?.professor).toBeNull();
  });

  it("refuses an empty name, a name in use and a course of another user", async () => {
    expect((await save("", "Ana")).errors.name).toBeTruthy();
    expect((await save("FISICA", "Ana")).errors.name).toBe("Este semestre já tem uma disciplina com esse nome.");
    giveAway();
    expect(await save("Meu", "")).toEqual(NOT_FOUND);
    expect(row()).toEqual(course);
  });
});

describe("deleteCourseAction", () => {
  it("everything of the course goes; its files stay in the term, also on disk; the rest is untouched", async () => {
    const file = fill(course);
    const kept = fill(other);
    const storage = await LocalFileStorage.open(path.join(ctx.dir, "files"));
    await storage.save(file.id, sampleFiles.pdf);
    const before = TABLES.map((table) => ctx.db.select().from(table).all().length);

    await expect(deleteCourseAction(course.id)).rejects.toThrow(`redirect /terms/${term.id}`);
    for (const table of [assessments, lessons, scheduleSlots])
      expect(ctx.db.select({ courseId: table.courseId }).from(table).all().every((r) => r.courseId === other.id)).toBe(true);
    expect(before.slice(0, 4).map((n, i) => [n, ctx.db.select().from(TABLES[i]).all().length])).toEqual([
      [4, 2],
      [3, 2], // the exam of the other course and the holiday
      [before[2], before[2] / 2],
      [2, 1],
    ]);
    expect(ctx.db.select().from(events).all().map((e) => e.kind).sort()).toEqual(["exam", "holiday"]);
    expect(ctx.db.select().from(courses).all()).toEqual([other]);
    expect(ctx.db.select().from(materials).all()).toEqual([{ ...file, courseId: null }, kept]);
    expect(ctx.db.select().from(aiJobs).all()).toHaveLength(2);
    expect(fs.existsSync(path.join(ctx.dir, "files", file.id))).toBe(true);
  });

  it("a course of another user is not found, and stays", async () => {
    fill(course);
    giveAway();
    const before = all();
    expect(await deleteCourseAction(course.id)).toEqual(NOT_FOUND);
    expect(await deleteCourseAction("x")).toEqual(NOT_FOUND);
    expect(all()).toEqual(before);
  });

  it("fails at the last step: nothing changes", async () => {
    fill(course);
    const before = all();
    ctx.db.$client.exec("CREATE TRIGGER fail BEFORE DELETE ON courses BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(deleteCourseAction(course.id)).rejects.toThrow("boom");
    expect(all()).toEqual(before);
  });
});

it("courseContents counts what the question says", () => {
  fill(course);
  fill(other);
  ctx.db.update(assessments).set({ grade: 0 }).where(eq(assessments.name, "P1")).run();
  ctx.db.update(courses).set({ gradingRule: { version: 1 }, workloadHours: 60, minimumAttendance: 0.75 }).where(eq(courses.id, course.id)).run();
  const mine = ctx.db.select().from(lessons).where(eq(lessons.courseId, course.id)).all();
  const mark = (index: number, values: Partial<typeof lessons.$inferInsert>) =>
    ctx.db.update(lessons).set(values).where(eq(lessons.id, mine[index].id)).run();
  mark(0, { attendance: "attended" });
  mark(1, { attendance: "absent", hoursOverride: 3 });
  mark(2, { hoursOverride: 3 });
  expect(courseContents(ctx.db, course.id)).toEqual({
    assessments: 2, graded: 1, slots: 1, lessons: mine.length, typed: 3, withCorrectedHours: 2, rule: true,
    workload: true, minimumAttendance: true, files: 1,
  });
  expect(courseContents(ctx.db, s.course(term.id, "Vazia").id)).toEqual({
    assessments: 0, graded: 0, slots: 0, lessons: 0, typed: 0, withCorrectedHours: 0, rule: false,
    workload: false, minimumAttendance: false, files: 0,
  });
});

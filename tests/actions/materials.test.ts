import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteMaterialAction, moveMaterialAction, renameMaterialAction } from "@/actions/materials";
import { insertAssessmentIn } from "@/db/calendar";
import { findCourseGrades } from "@/db/grades";
import { withUses } from "@/db/material-edits";
import type { Db } from "@/db/open";
import { aiJobs, assessments, events, lessons, materials, scheduleSlots, terms, users } from "@/db/schema";
import { DRAFT_SCHEMA_VERSION } from "@/domain/draft-flag";
import type { FileStorage } from "@/storage/file-storage";
import { LocalFileStorage } from "@/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, storage: undefined as FileStorage | undefined }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/storage", () => ({ getFileStorage: async () => shared.storage }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
let term: ReturnType<ReturnType<typeof seed>["term"]>;
let course: ReturnType<ReturnType<typeof seed>["course"]>;
let file: ReturnType<ReturnType<typeof seed>["material"]>;
let storage: LocalFileStorage;
const START = { errors: {} };
const DONE = { errors: {}, done: true };
const NOT_FOUND = { errors: { form: "Não encontrado. Recarregue a página." } };

beforeEach(async () => {
  ctx = createTestDb();
  shared.db = ctx.db;
  storage = await LocalFileStorage.open(path.join(ctx.dir, "files"));
  shared.storage = storage;
  s = seed(ctx.db);
  term = s.term();
  course = s.course(term.id);
  file = s.material(term.id, course.id);
  await storage.save(file.id, sampleFiles.pdf);
});
afterEach(() => ctx.cleanup());

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const row = (id = file.id) => ctx.db.select().from(materials).where(eq(materials.id, id)).get();
const onDisk = (id = file.id) => fs.existsSync(path.join(ctx.dir, "files", id));
// The term, and so everything in it, now belongs to someone else.
const giveAway = () => {
  const other = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
  ctx.db.update(terms).set({ userId: other }).run();
};
// Everything the plan and the schedule gave to the course.
function readFrom(materialId: string) {
  ctx.db.transaction((tx) => {
    for (const name of ["P1", "P2"])
      insertAssessmentIn(tx, course, { name, kind: "exam", date: "2026-10-02", weight: 0.5 }, { materialId, page: 2 });
  });
  const slot = s.slot(course.id, { sourceMaterialId: materialId });
  ctx.db.insert(lessons).values({ courseId: course.id, slotId: slot.id, date: "2026-08-10", attendance: "absent" }).run();
  const draft = {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    flow: "syllabus",
    confirmedCourseId: course.id,
    gradingRule: { text: "Média = P1 + P2", page: 2, flags: [] },
  };
  ctx.db.insert(aiJobs).values({ materialId, flow: "syllabus", status: "completed", draft }).run();
}

describe("renameMaterialAction", () => {
  it("changes only the name shown, cleaned", async () => {
    expect(await renameMaterialAction(file.id, START, form({ name: "  Plano \u0000novo.pdf " }))).toEqual(DONE);
    expect(row()).toEqual({ ...file, originalName: "Plano novo.pdf" });
    expect(onDisk()).toBe(true);
  });

  it("refuses an empty or very long name, and a file of another user", async () => {
    expect((await renameMaterialAction(file.id, START, form({ name: " " }))).errors.name).toBe("Informe o nome do arquivo.");
    expect((await renameMaterialAction(file.id, START, form({ name: "a".repeat(256) }))).errors.name).toContain("255");
    giveAway();
    expect(await renameMaterialAction(file.id, START, form({ name: "Meu" }))).toEqual(NOT_FOUND);
    expect(await renameMaterialAction("x", START, form({ name: "Meu" }))).toEqual(NOT_FOUND);
    expect(row()).toEqual(file);
  });
});

describe("moveMaterialAction", () => {
  it("to another course and to the term; what was read from it stays in its course", async () => {
    readFrom(file.id);
    const other = s.course(term.id, "Algoritmos");
    expect(await moveMaterialAction(file.id, START, form({ place: other.id }))).toEqual(DONE);
    expect(row()?.courseId).toBe(other.id);
    expect(await moveMaterialAction(file.id, START, form({ place: "term" }))).toEqual(DONE);
    expect(row()?.courseId).toBeNull();
    const grades = findCourseGrades(ctx.db, s.userId, course.id)!;
    expect(grades.assessments).toHaveLength(2);
    expect(grades.planRule).toMatchObject({ materialId: file.id });
  });

  it("refuses a course of another term, no choice, and a file of another user", async () => {
    const elsewhere = s.course(s.term("2027/1", "2027-02-01", "2027-07-01").id);
    expect((await moveMaterialAction(file.id, START, form({ place: elsewhere.id }))).errors.place).toBe(
      "Escolha uma disciplina deste semestre.",
    );
    expect((await moveMaterialAction(file.id, START, form({}))).errors.place).toBeTruthy();
    giveAway();
    expect(await moveMaterialAction(file.id, START, form({ place: "term" }))).toEqual(NOT_FOUND);
    expect(row()).toEqual(file);
  });
});

describe("deleteMaterialAction", () => {
  it("deletes the file, its row and its readings; what came from it stays, without the source", async () => {
    readFrom(file.id);
    const kept = s.material(term.id, course.id, file.sha256); // the same contents, sent twice
    await storage.save(kept.id, sampleFiles.pdf);
    expect(withUses(ctx.db, [file, kept]).map((material) => material.use)).toEqual([
      { assessments: 2, planRule: true },
      { assessments: 0, planRule: false },
    ]);

    expect(await deleteMaterialAction(file.id)).toEqual(DONE);
    expect(row()).toBeUndefined();
    expect(onDisk()).toBe(false);
    expect(ctx.db.select().from(aiJobs).all()).toEqual([]);
    const noSource = { sourceMaterialId: null, sourcePage: null };
    expect(ctx.db.select().from(assessments).all()).toMatchObject([{ name: "P1", weight: 0.5, ...noSource }, { name: "P2", ...noSource }]);
    expect(ctx.db.select().from(events).all()).toMatchObject([{ date: "2026-10-02", ...noSource }, noSource]);
    expect(ctx.db.select().from(scheduleSlots).all()).toMatchObject([{ sourceMaterialId: null }]);
    expect(ctx.db.select().from(lessons).all()).toMatchObject([{ attendance: "absent" }]);
    expect(findCourseGrades(ctx.db, s.userId, course.id)?.planRule).toBeNull();
    // The other copy has its own file.
    expect(row(kept.id)).toBeTruthy();
    expect(onDisk(kept.id)).toBe(true);
  });

  it("refuses while the AI reads it, and works with a reading in any other state", async () => {
    const { id } = ctx.db.insert(aiJobs).values({ materialId: file.id, flow: "syllabus", status: "running" }).returning().get();
    expect((await deleteMaterialAction(file.id)).errors.form).toBe(
      "A IA está lendo este arquivo agora. Espere a leitura terminar e tente de novo.",
    );
    expect(row()).toEqual(file);
    expect(onDisk()).toBe(true);
    ctx.db.update(aiJobs).set({ status: "pending" }).where(eq(aiJobs.id, id)).run();
    expect(await deleteMaterialAction(file.id)).toEqual(DONE);
  });

  it("a file of another user is not found, and stays", async () => {
    giveAway();
    expect(await deleteMaterialAction(file.id)).toEqual(NOT_FOUND);
    expect(row()).toEqual(file);
    expect(onDisk()).toBe(true);
  });

  it("the database fails halfway: nothing changes, and the file is still on disk", async () => {
    readFrom(file.id);
    const before = [assessments, events, scheduleSlots, aiJobs, materials].map((table) => ctx.db.select().from(table).all());
    ctx.db.$client.exec("CREATE TRIGGER fail BEFORE DELETE ON materials BEGIN SELECT RAISE(ABORT, 'boom'); END");
    await expect(deleteMaterialAction(file.id)).rejects.toThrow("boom");
    expect([assessments, events, scheduleSlots, aiJobs, materials].map((table) => ctx.db.select().from(table).all())).toEqual(before);
    expect(onDisk()).toBe(true);
  });

  it("the disk refuses: says which file is left", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(storage, "delete").mockRejectedValue(Object.assign(new Error("no"), { code: "EACCES" }));
    expect((await deleteMaterialAction(file.id)).errors.form).toContain(file.id);
    expect(row()).toBeUndefined();
    vi.restoreAllMocks();
  });
});

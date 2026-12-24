import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  countMaterialsByCourse,
  createCourse,
  createTerm,
  findUserCourse,
  listTermCourses,
  listUserTerms,
} from "../../src/db/terms";
import { updateCourse } from "../../src/db/course-edits";
import { updateTerm } from "../../src/db/term-edits";
import { users } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import { uploadMaterial } from "../../src/services/upload-material";
import { LocalFileStorage } from "../../src/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let userId: string;
let otherUserId: string;

const term = (name: string, startDate = "2027-02-01", endDate = "2027-07-01") => ({ name, startDate, endDate });

function mustCreateTerm(uid: string, name: string, start?: string, end?: string) {
  const result = createTerm(ctx.db, uid, term(name, start, end));
  if (!result.ok) throw new Error(result.reason);
  return result.value;
}

beforeEach(() => {
  ctx = createTestDb();
  userId = ensureSingleUser(ctx.db).id;
  otherUserId = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
});

afterEach(() => ctx.cleanup());

describe("terms", () => {
  it("lists only the user's terms, newest start first", () => {
    mustCreateTerm(userId, "2026/2", "2026-08-01", "2026-12-15");
    mustCreateTerm(userId, "2027/1", "2027-02-01", "2027-07-01");
    mustCreateTerm(otherUserId, "Do colega");
    expect(listUserTerms(ctx.db, userId).map((t) => t.name)).toEqual(["2027/1", "2026/2"]);
  });

  it("answers duplicate_name instead of throwing", () => {
    mustCreateTerm(userId, "Verão 2027");
    expect(createTerm(ctx.db, userId, term(" verao   2027 "))).toEqual({
      ok: false,
      reason: "duplicate_name",
    });
  });

  it("lets another user use the same name", () => {
    mustCreateTerm(userId, "2027/1");
    expect(createTerm(ctx.db, otherUserId, term("2027/1")).ok).toBe(true);
  });

  it("renames and recomputes the name key", () => {
    const t = mustCreateTerm(userId, "2027/1");
    const result = updateTerm(ctx.db, userId, t.id, term("  Primeiro de 2027 "));
    expect(result.ok && result.value).toMatchObject({ name: "Primeiro de 2027", nameKey: "primeiro de 2027" });
  });

  it("does not rename another user's term", () => {
    const t = mustCreateTerm(otherUserId, "Do colega");
    expect(updateTerm(ctx.db, userId, t.id, term("Meu"))).toEqual({ ok: false, reason: "not_found" });
  });

  it("refuses renaming to a name already in use", () => {
    mustCreateTerm(userId, "2026/2", "2026-08-01", "2026-12-15");
    const t = mustCreateTerm(userId, "2027/1");
    expect(updateTerm(ctx.db, userId, t.id, term("2026/2"))).toEqual({ ok: false, reason: "duplicate_name" });
  });
});

describe("courses", () => {
  it("lists courses oldest first, which fixes their color", () => {
    const t = mustCreateTerm(userId, "2027/1");
    createCourse(ctx.db, t.id, { name: "Física", professor: null });
    createCourse(ctx.db, t.id, { name: "Cálculo", professor: "Ana" });
    expect(listTermCourses(ctx.db, t.id).map((c) => c.name)).toEqual(["Física", "Cálculo"]);
  });

  it("answers duplicate_name for the same name in the same term", () => {
    const t = mustCreateTerm(userId, "2027/1");
    createCourse(ctx.db, t.id, { name: "Cálculo I", professor: null });
    expect(createCourse(ctx.db, t.id, { name: "CALCULO  I", professor: null })).toEqual({
      ok: false,
      reason: "duplicate_name",
    });
  });

  it("finds and renames only the user's courses", () => {
    const mine = mustCreateTerm(userId, "2027/1");
    const theirs = mustCreateTerm(otherUserId, "Do colega");
    const myCourse = createCourse(ctx.db, mine.id, { name: "Cálculo", professor: null });
    const theirCourse = createCourse(ctx.db, theirs.id, { name: "Segredo", professor: null });
    if (!myCourse.ok || !theirCourse.ok) throw new Error("setup");

    expect(findUserCourse(ctx.db, userId, myCourse.value.id)?.name).toBe("Cálculo");
    expect(findUserCourse(ctx.db, userId, theirCourse.value.id)).toBeUndefined();
    expect(updateCourse(ctx.db, userId, theirCourse.value.id, { name: "Meu", professor: null })).toEqual({ ok: false, reason: "not_found" });
    const renamed = updateCourse(ctx.db, userId, myCourse.value.id, { name: "Cálculo I", professor: "Ana" });
    expect(renamed.ok && renamed.value).toMatchObject({ name: "Cálculo I", nameKey: "calculo i", professor: "Ana" });
  });

  it("counts materials per course", async () => {
    const t = mustCreateTerm(userId, "2027/1");
    const c = createCourse(ctx.db, t.id, { name: "Cálculo", professor: null });
    if (!c.ok) throw new Error("setup");
    const storage = await LocalFileStorage.open(`${ctx.dir}/files`);
    for (const courseId of [c.value.id, c.value.id, null]) {
      await uploadMaterial(
        { db: ctx.db, storage },
        { userId, termId: t.id, courseId, fileName: "a.pdf", bytes: sampleFiles.pdf, allowDuplicate: true, maxBytes: 1024, aiFlow: null, acceptAiPrivacy: false },
      );
    }
    expect(countMaterialsByCourse(ctx.db, t.id)).toEqual(new Map([[c.value.id, 2]]));
  });
});

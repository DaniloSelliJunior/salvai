import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nameFields } from "../../src/domain/name-key";
import { courses, materials, terms } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import {
  cleanOriginalName,
  uploadMaterial,
  type UploadInput,
} from "../../src/materials/upload-material";
import { LocalFileStorage } from "../../src/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let storage: LocalFileStorage;
let filesDir: string;
let base: UploadInput;
let otherTermCourseId: string;

beforeEach(async () => {
  ctx = createTestDb();
  filesDir = path.join(ctx.dir, "files");
  storage = await LocalFileStorage.open(filesDir);
  const user = ensureSingleUser(ctx.db);
  const term = ctx.db
    .insert(terms)
    .values({ userId: user.id, ...nameFields("2027/1"), startDate: "2027-02-01", endDate: "2027-07-01" })
    .returning()
    .get();
  const course = ctx.db
    .insert(courses)
    .values({ termId: term.id, ...nameFields("Cálculo") })
    .returning()
    .get();
  const otherTerm = ctx.db
    .insert(terms)
    .values({ userId: user.id, ...nameFields("2027/2"), startDate: "2027-08-01", endDate: "2027-12-15" })
    .returning()
    .get();
  otherTermCourseId = ctx.db
    .insert(courses)
    .values({ termId: otherTerm.id, ...nameFields("Física") })
    .returning()
    .get().id;

  base = {
    userId: user.id,
    termId: term.id,
    courseId: course.id,
    fileName: "plano.pdf",
    bytes: sampleFiles.pdf,
    allowDuplicate: false,
    maxBytes: 1024,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  ctx.cleanup();
});

const upload = (overrides: Partial<UploadInput> = {}) =>
  uploadMaterial({ db: ctx.db, storage }, { ...base, ...overrides });
const storedFiles = () => fs.readdirSync(filesDir);
const rows = () => ctx.db.select().from(materials).all();

describe("successful upload", () => {
  it("stores the file under the material ID and the row as confirmed", async () => {
    const result = await upload();
    if (!result.ok) throw new Error(result.reason);
    expect(result.material).toMatchObject({
      originalName: "plano.pdf",
      mimeType: "application/pdf",
      sizeBytes: sampleFiles.pdf.byteLength,
      reviewStatus: "confirmed",
      courseId: base.courseId,
    });
    expect(result.material.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(storedFiles()).toEqual([result.material.id]);
    const back = await new Response(await storage.read(result.material.id)).arrayBuffer();
    expect(new Uint8Array(back)).toEqual(sampleFiles.pdf);
  });

  it("uses the type from the bytes, not from the name", async () => {
    const result = await upload({ fileName: "foto.pdf", bytes: sampleFiles.png });
    expect(result.ok && result.material.mimeType).toBe("image/png");
  });

  it("accepts a term-wide file without course", async () => {
    const result = await upload({ courseId: null });
    expect(result.ok && result.material.courseId).toBeNull();
  });
});

describe("validation order and refusals (nothing is stored)", () => {
  it.each([
    ["empty", { bytes: new Uint8Array() }],
    ["too_large", { bytes: new Uint8Array(2048).fill(1) }],
    ["unsupported_type", { bytes: sampleFiles.docx }],
    ["term_not_found", { termId: randomUUID() }],
    ["course_not_found", { courseId: randomUUID() }],
  ] as const)("%s", async (reason, overrides) => {
    const result = await upload(overrides);
    expect(result).toEqual({ ok: false, reason });
    expect(storedFiles()).toEqual([]);
    expect(rows()).toHaveLength(0);
  });

  it("refuses a course from another term before touching the disk", async () => {
    const result = await upload({ courseId: otherTermCourseId });
    expect(result).toEqual({ ok: false, reason: "course_not_found" });
    expect(storedFiles()).toEqual([]);
  });

  it("checks size before signature: a big unsupported file is too_large", async () => {
    const big = new Uint8Array(2048);
    big.set(sampleFiles.docx);
    expect(await upload({ bytes: big })).toEqual({ ok: false, reason: "too_large" });
  });
});

describe("duplicates", () => {
  it("answers duplicate with the earlier material and stores nothing", async () => {
    const first = await upload();
    if (!first.ok) throw new Error(first.reason);

    const second = await upload({ fileName: "copia.pdf", courseId: null });
    expect(second).toMatchObject({
      ok: false,
      reason: "duplicate",
      duplicate: {
        id: first.material.id,
        originalName: "plano.pdf",
        termName: "2027/1",
        courseName: "Cálculo",
      },
    });
    expect(storedFiles()).toEqual([first.material.id]);
    expect(rows()).toHaveLength(1);
  });

  it("saves a second copy when allowDuplicate is true", async () => {
    await upload();
    const second = await upload({ allowDuplicate: true });
    expect(second.ok).toBe(true);
    expect(storedFiles()).toHaveLength(2);
    expect(rows()).toHaveLength(2);
  });

  it("finds duplicates across terms of the same user", async () => {
    await upload();
    const other = ctx.db.select().from(courses).all().find((c) => c.id === otherTermCourseId)!;
    const result = await upload({ termId: other.termId, courseId: other.id });
    expect(result.ok).toBe(false);
  });
});

describe("database failure after the file was saved", () => {
  it("deletes the saved file and rethrows the error", async () => {
    // A real failure inside SQLite, not a mock: every insert is aborted.
    ctx.db.$client.exec(`
      CREATE TRIGGER fail_insert BEFORE INSERT ON materials
      BEGIN SELECT RAISE(ABORT, 'falha simulada no banco'); END;
    `);
    const save = vi.spyOn(storage, "save");
    const remove = vi.spyOn(storage, "delete");

    await expect(upload()).rejects.toThrow(/falha simulada no banco/);

    // The file was really written, then removed.
    expect(save).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(save.mock.calls[0][0]);
    expect(storedFiles()).toEqual([]);
    expect(rows()).toHaveLength(0);
  });
});

describe("cleanOriginalName", () => {
  it("removes control characters and outer spaces", () => {
    expect(cleanOriginalName("  pla\u0000no\n.pdf ")).toBe("plano.pdf");
  });

  it("limits the length and never returns empty", () => {
    expect(Array.from(cleanOriginalName("á".repeat(300)))).toHaveLength(255);
    expect(cleanOriginalName(" \u0001 ")).toBe("arquivo");
  });
});

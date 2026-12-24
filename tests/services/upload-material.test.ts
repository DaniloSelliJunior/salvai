import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nameFields } from "../../src/domain/name-key";
import { cleanOriginalName } from "../../src/domain/original-name";
import { aiJobs, courses, materials, terms, users } from "../../src/db/schema";
import { AI_MAX_FILE_BYTES } from "../../src/domain/ai-reading";
import { ensureSingleUser } from "../../src/db/users";
import {
  uploadMaterial,
  type UploadInput,
} from "../../src/services/upload-material";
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
    aiFlow: null,
    acceptAiPrivacy: false,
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
  it("stores the file under the material ID and the row", async () => {
    const result = await upload();
    if (!result.ok) throw new Error(result.reason);
    expect(result.material).toMatchObject({
      originalName: "plano.pdf",
      mimeType: "application/pdf",
      sizeBytes: sampleFiles.pdf.byteLength,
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

describe("AI reading", () => {
  const jobs = () => ctx.db.select().from(aiJobs).all();
  const acceptedAt = () => ctx.db.select().from(users).get()!.aiPrivacyAcceptedAt;
  // Just above 14 MB, with a PDF signature.
  const bigPdf = () => {
    const bytes = new Uint8Array(AI_MAX_FILE_BYTES + 1);
    bytes.set(sampleFiles.pdf);
    return bytes;
  };

  it("only stores the file when no reading is asked", async () => {
    const result = await upload();
    if (!result.ok) throw new Error(result.reason);
    expect(result.aiJob).toBeNull();
    expect(jobs()).toEqual([]);
  });

  it("asks for the privacy notice before the first reading, saving nothing", async () => {
    const save = vi.spyOn(storage, "save");
    const result = await upload({ aiFlow: "schedule" });
    expect(result).toEqual({ ok: false, reason: "ai_privacy_required" });
    expect(save).not.toHaveBeenCalled();
    expect(rows()).toEqual([]);
    expect(jobs()).toEqual([]);
    expect(acceptedAt()).toBeNull();
  });

  it("queues the reading and records the acceptance together", async () => {
    const result = await upload({ aiFlow: "syllabus", acceptAiPrivacy: true });
    if (!result.ok) throw new Error(result.reason);
    expect(result.aiJob).toMatchObject({ materialId: result.material.id, flow: "syllabus", status: "pending", attempts: 0 });
    expect(jobs()).toHaveLength(1);
    expect(acceptedAt()).toBeInstanceOf(Date);
  });

  it("does not ask again once accepted, and keeps the first acceptance", async () => {
    await upload({ aiFlow: "schedule", acceptAiPrivacy: true });
    const first = acceptedAt();
    const result = await upload({ aiFlow: "schedule", bytes: sampleFiles.png });
    if (!result.ok) throw new Error(result.reason);
    expect(result.aiJob?.flow).toBe("schedule");
    expect(acceptedAt()).toEqual(first);
  });

  it("does not record the acceptance when no reading is asked", async () => {
    await upload({ acceptAiPrivacy: true });
    expect(acceptedAt()).toBeNull();
  });

  it("refuses to read a file above 14 MB, but stores it when no reading is asked", async () => {
    const maxBytes = 20 * 1024 * 1024;
    const refused = await upload({ bytes: bigPdf(), maxBytes, aiFlow: "syllabus", acceptAiPrivacy: true });
    expect(refused).toEqual({ ok: false, reason: "too_large_for_ai" });
    expect(rows()).toEqual([]);
    expect(acceptedAt()).toBeNull();

    const stored = await upload({ bytes: bigPdf(), maxBytes });
    expect(stored.ok).toBe(true);
  });

  it("asks for the privacy notice before the duplicate question", async () => {
    await upload();
    expect(await upload({ aiFlow: "syllabus" })).toEqual({ ok: false, reason: "ai_privacy_required" });
    const duplicate = await upload({ aiFlow: "syllabus", acceptAiPrivacy: true });
    expect(duplicate).toMatchObject({ ok: false, reason: "duplicate" });
    const saved = await upload({ aiFlow: "syllabus", acceptAiPrivacy: true, allowDuplicate: true });
    expect(saved.ok && saved.aiJob?.status).toBe("pending");
  });

  it("saves neither material, reading nor acceptance when the reading fails to save", async () => {
    ctx.db.$client.exec(`
      CREATE TRIGGER fail_job BEFORE INSERT ON ai_jobs
      BEGIN SELECT RAISE(ABORT, 'falha simulada no banco'); END;
    `);
    await expect(upload({ aiFlow: "schedule", acceptAiPrivacy: true })).rejects.toThrow(/falha simulada/);
    expect(rows()).toEqual([]);
    expect(storedFiles()).toEqual([]);
    expect(acceptedAt()).toBeNull();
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

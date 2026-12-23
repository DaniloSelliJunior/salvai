import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/materials/[id]/file/route";
import { nameFields } from "../../src/domain/name-key";
import { terms, users } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import { uploadMaterial } from "../../src/services/upload-material";
import { LocalFileStorage } from "../../src/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { createTestDb } from "../helpers/test-db";

// Outside a request, Next's connection() has nothing to wait for.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "127.0.0.1:3000" }) }));

let ctx: ReturnType<typeof createTestDb>;
let storage: LocalFileStorage;
let ownMaterialId: string;
let otherUsersMaterialId: string;

async function addMaterial(userId: string, termName: string, fileName: string) {
  const term = ctx.db
    .insert(terms)
    .values({ userId, ...nameFields(termName), startDate: "2027-02-01", endDate: "2027-07-01" })
    .returning()
    .get();
  const result = await uploadMaterial(
    { db: ctx.db, storage },
    {
      userId,
      termId: term.id,
      courseId: null,
      fileName,
      bytes: sampleFiles.pdf,
      allowDuplicate: true,
      maxBytes: 1024,
      aiFlow: null,
      acceptAiPrivacy: false,
    },
  );
  if (!result.ok) throw new Error(result.reason);
  return result.material.id;
}

beforeEach(async () => {
  ctx = createTestDb();
  vi.stubEnv("DATA_DIR", ctx.dir);
  storage = await LocalFileStorage.open(path.join(ctx.dir, "files"));

  // The current user is the oldest one; the second exists only to own data
  // that must stay invisible.
  const me = ensureSingleUser(ctx.db);
  const other = ctx.db
    .insert(users)
    .values({ name: "Colega", createdAt: new Date(me.createdAt.getTime() + 1000) })
    .returning()
    .get();

  ownMaterialId = await addMaterial(me.id, "2027/1", "Cálculo – lista 1.pdf");
  otherUsersMaterialId = await addMaterial(other.id, "Semestre do colega", "segredo.pdf");
});

afterEach(() => {
  const g = globalThis as { salvaiDb?: unknown; salvaiStorage?: unknown };
  delete g.salvaiDb;
  delete g.salvaiStorage;
  vi.unstubAllEnvs();
  ctx.cleanup();
});

function get(id: string, host = "127.0.0.1:3000") {
  const headers = new Headers();
  headers.set("host", host);
  const request = { headers } as unknown as Request;
  return GET(request, { params: Promise.resolve({ id }) });
}

describe("GET /api/materials/[id]/file", () => {
  it("streams the user's own file with safe headers", async () => {
    const response = await get(ownMaterialId);
    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(sampleFiles.pdf);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "content-type": "application/pdf",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cross-origin-resource-policy": "same-origin",
      "cache-control": "private, no-store",
    });
  });

  it("sends the accented name encoded in Content-Disposition", async () => {
    const response = await get(ownMaterialId);
    expect(response.headers.get("content-disposition")).toBe(
      `inline; filename="Calculo _ lista 1.pdf"; ` +
        `filename*=UTF-8''C%C3%A1lculo%20%E2%80%93%20lista%201.pdf`,
    );
  });

  it("answers 404, not 403, for another user's material", async () => {
    const response = await get(otherUsersMaterialId);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "not_found", message: "Material não encontrado." },
    });
  });

  it("answers exactly the same for a material that does not exist", async () => {
    const other = await get(otherUsersMaterialId);
    const missing = await get(randomUUID());
    expect(missing.status).toBe(other.status);
    expect(await missing.json()).toEqual(await other.json());
  });

  it.each(["../../.env", "abc", ""])("answers 404 for the invalid id %j", async (id) => {
    expect((await get(id)).status).toBe(404);
  });

  it("refuses a foreign Host (DNS rebinding)", async () => {
    expect((await get(ownMaterialId, "site-malicioso.example:3000")).status).toBe(403);
  });

  it("answers 404 file_missing when the row exists but the file is gone", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fs.rmSync(path.join(ctx.dir, "files", ownMaterialId));
    const response = await get(ownMaterialId);
    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe("file_missing");
  });
});

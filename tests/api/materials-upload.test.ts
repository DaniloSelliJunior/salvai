import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/materials/route";
import { nameFields } from "../../src/domain/name-key";
import { aiJobs, materials, terms } from "../../src/db/schema";
import { ensureSingleUser } from "../../src/db/users";
import { LocalFileStorage } from "../../src/storage/local-file-storage";
import { sampleFiles } from "../helpers/files";
import { createTestDb } from "../helpers/test-db";

// Outside a request, Next's connection() has nothing to wait for.
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "127.0.0.1:3000" }) }));

const g = globalThis as { salvaiDb?: unknown; salvaiStorage?: unknown; salvaiAiProcessorWake?: () => void };

let ctx: ReturnType<typeof createTestDb>;
let termId: string;
let wake: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  ctx = createTestDb();
  vi.stubEnv("DATA_DIR", ctx.dir);
  await LocalFileStorage.open(path.join(ctx.dir, "files"));
  const user = ensureSingleUser(ctx.db);
  termId = ctx.db
    .insert(terms)
    .values({ userId: user.id, ...nameFields("2027/1"), startDate: "2027-02-01", endDate: "2027-07-01" })
    .returning()
    .get().id;
  wake = vi.fn<() => void>();
  g.salvaiAiProcessorWake = wake;
});

afterEach(() => {
  delete g.salvaiDb;
  delete g.salvaiStorage;
  delete g.salvaiAiProcessorWake;
  vi.unstubAllEnvs();
  ctx.cleanup();
});

// A multipart request as the browser sends it, with the headers the route
// checks (local Host, same origin, Content-Length).
async function post(fields: Record<string, string>, bytes: Uint8Array<ArrayBuffer> = sampleFiles.pdf) {
  const form = new FormData();
  form.set("file", new File([bytes], "horario.pdf"));
  form.set("termId", termId);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  const encoded = new Request("http://127.0.0.1:3000/api/materials", { method: "POST", body: form });
  const body = new Uint8Array(await encoded.arrayBuffer());
  const headers = new Headers({
    host: "127.0.0.1:3000",
    origin: "http://127.0.0.1:3000",
    "sec-fetch-site": "same-origin",
    "content-type": encoded.headers.get("content-type")!,
    "content-length": String(body.byteLength),
  });
  return POST(new Request("http://127.0.0.1:3000/api/materials", { method: "POST", body, headers }));
}

describe("POST /api/materials with a reading", () => {
  it("asks for the privacy notice first, then queues the reading and wakes the processor", async () => {
    const asked = await post({ aiFlow: "schedule" });
    expect(asked.status).toBe(409);
    expect((await asked.json()).error.code).toBe("ai_privacy_required");
    expect(ctx.db.select().from(materials).all()).toEqual([]);
    expect(wake).not.toHaveBeenCalled();

    const saved = await post({ aiFlow: "schedule", acceptAiPrivacy: "true" });
    expect(saved.status).toBe(201);
    const data = await saved.json();
    expect(data.aiJob).toMatchObject({ flow: "schedule", status: "pending", materialId: data.material.id });
    expect(ctx.db.select().from(aiJobs).all()).toHaveLength(1);
    expect(wake).toHaveBeenCalledTimes(1);
  });

  it("stores without a reading, and without waking the processor", async () => {
    const saved = await post({});
    expect(saved.status).toBe(201);
    expect((await saved.json()).aiJob).toBeNull();
    expect(wake).not.toHaveBeenCalled();
  });

  it("refuses an unknown reading", async () => {
    const refused = await post({ aiFlow: "grades" });
    expect(refused.status).toBe(400);
    expect((await refused.json()).error.message).toContain("Leitura inválida.");
  });

  it("refuses to read a file above 14 MB", async () => {
    const big = new Uint8Array(14 * 1024 * 1024 + 1);
    big.set(sampleFiles.pdf);
    const refused = await post({ aiFlow: "syllabus", acceptAiPrivacy: "true" }, big);
    expect(refused.status).toBe(413);
    expect(await refused.json()).toMatchObject({
      error: { code: "too_large_for_ai", message: "Grande demais para leitura automática; cadastre à mão." },
    });
  });
});

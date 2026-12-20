import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAiJob, latestReadings, withReadings } from "@/db/ai-jobs";
import { aiJobs } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
beforeEach(() => {
  ctx = createTestDb();
});
afterEach(() => ctx.cleanup());

describe("latestReadings", () => {
  it("returns the newest reading of each material, and nothing for the others", () => {
    const s = seed(ctx.db);
    const term = s.term();
    const read = s.material(term.id);
    const plain = s.material(term.id);
    const old = createAiJob(ctx.db, read.id, "schedule");
    ctx.db
      .update(aiJobs)
      .set({ status: "failed", errorKind: "permanent", error: "A leitura por IA ainda não está configurada.", createdAt: new Date(1000) })
      .where(eq(aiJobs.id, old.id))
      .run();
    const latest = createAiJob(ctx.db, read.id, "syllabus");

    const readings = latestReadings(ctx.db, [read.id, plain.id]);
    expect(readings.get(read.id)).toEqual({ jobId: latest.id, status: "pending", flow: "syllabus", error: null });
    expect(readings.has(plain.id)).toBe(false);

    expect(withReadings(ctx.db, [plain, read]).map((m) => m.reading?.status ?? null)).toEqual([null, "pending"]);
  });

  it("does not query for an empty list", () => {
    expect(latestReadings(ctx.db, []).size).toBe(0);
  });
});

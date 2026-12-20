import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAiJob } from "@/db/ai-jobs";
import type { Db } from "@/db/open";
import { aiJobs } from "@/db/schema";
import { retryFailedReading } from "@/services/retry-reading";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
});
afterEach(() => ctx.cleanup());

const job = (id: string) => db.select().from(aiJobs).where(eq(aiJobs.id, id)).get()!;
const NOW = new Date(Date.UTC(2026, 11, 20, 15));

function failedReading() {
  const s = seed(db);
  const term = s.term("2026/2", "2026-08-03", "2026-12-11");
  const material = s.material(term.id);
  const created = createAiJob(db, material.id, "syllabus");
  db.update(aiJobs)
    .set({
      status: "failed",
      attempts: 5,
      invalidResponses: 1,
      nextAttemptAt: new Date(NOW.getTime() + 60_000),
      errorKind: "rate_limit",
      error: "O limite de uso da IA foi atingido.",
    })
    .where(eq(aiJobs.id, created.id))
    .run();
  return { s, material, jobId: created.id };
}

describe("retryFailedReading", () => {
  it("puts a failed reading back in the queue, cleared, and wakes the processor", () => {
    const { s, material, jobId } = failedReading();
    const wake = vi.fn();
    expect(retryFailedReading(db, s.userId, jobId, NOW, wake)).toMatchObject({ ok: true, material: { id: material.id } });
    expect(job(jobId)).toMatchObject({
      status: "pending",
      attempts: 0,
      invalidResponses: 0,
      nextAttemptAt: null,
      errorKind: null,
      error: null,
      updatedAt: NOW,
    });
    expect(wake).toHaveBeenCalledTimes(1);
  });

  it("is idempotent: a second click (or a reload) changes nothing and does not wake again", () => {
    const { s, jobId } = failedReading();
    const wake = vi.fn();
    retryFailedReading(db, s.userId, jobId, NOW, wake);
    expect(retryFailedReading(db, s.userId, jobId, NOW, wake)).toEqual({ ok: false, reason: "not_failed" });
    expect(db.select().from(aiJobs).all()).toHaveLength(1);
    expect(wake).toHaveBeenCalledTimes(1);
  });

  it("does not touch a reading that did not fail, nor someone else's", () => {
    const { s, jobId } = failedReading();
    const wake = vi.fn();
    expect(retryFailedReading(db, crypto.randomUUID(), jobId, NOW, wake)).toEqual({ ok: false, reason: "not_found" });
    db.update(aiJobs).set({ status: "discarded" }).where(eq(aiJobs.id, jobId)).run();
    expect(retryFailedReading(db, s.userId, jobId, NOW, wake)).toEqual({ ok: false, reason: "not_failed" });
    expect(job(jobId).status).toBe("discarded");
    expect(wake).not.toHaveBeenCalled();
  });

  it("respects one open reading per material", () => {
    const { s, material, jobId } = failedReading();
    createAiJob(db, material.id, "schedule"); // asked again meanwhile: pending
    const wake = vi.fn();
    expect(retryFailedReading(db, s.userId, jobId, NOW, wake)).toEqual({ ok: false, reason: "already_open" });
    expect(job(jobId).status).toBe("failed");
    expect(wake).not.toHaveBeenCalled();
  });
});

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../../src/db/open";
import { aiJobs } from "../../src/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
let materialId: string;

beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
  const s = seed(db);
  materialId = s.material(s.term().id).id;
});

afterEach(() => ctx.cleanup());

const addJob = (values: Partial<typeof aiJobs.$inferInsert> = {}) =>
  db.insert(aiJobs).values({ materialId, flow: "schedule", ...values }).returning().get();

describe("ai_jobs", () => {
  it("starts pending, with no attempts", () => {
    expect(addJob()).toMatchObject({ status: "pending", attempts: 0, invalidResponses: 0, draft: null, error: null });
  });

  it("stores the draft as JSON and reads it back as an object", () => {
    const draft = { slots: [{ course: "Cálculo", weekday: 1, start: "08:00" }], note: "aspas \" e acentos" };
    const job = addJob({ status: "awaiting_review", draft });
    expect(db.select().from(aiJobs).where(eq(aiJobs.id, job.id)).get()?.draft).toEqual(draft);
  });

  it("rejects text that is not JSON in the draft", () => {
    expect(() =>
      db.$client
        .prepare("INSERT INTO ai_jobs (id, material_id, flow, draft, created_at, updated_at) VALUES (?, ?, 'schedule', '{oops', 0, 0)")
        .run(crypto.randomUUID(), materialId),
    ).toThrow(/ai_jobs_draft_json/);
  });

  it("rejects 'awaiting review' without a draft", () => {
    expect(() => addJob({ status: "awaiting_review" })).toThrow(/ai_jobs_review_has_draft/);
  });

  it("rejects unknown flows and statuses", () => {
    const insert = (flow: string, status: string) =>
      db.$client
        .prepare("INSERT INTO ai_jobs (id, material_id, flow, status, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 0)")
        .run(crypto.randomUUID(), materialId, flow, status);
    expect(() => insert("calendar", "pending")).toThrow(/ai_jobs_flow_known/);
    expect(() => insert("schedule", "confirmed")).toThrow(/ai_jobs_status_known/);
  });

  it("rejects negative counters", () => {
    expect(() => addJob({ attempts: -1 })).toThrow(/ai_jobs_counters/);
  });

  describe("one open reading per material", () => {
    it.each(["pending", "running"] as const)("refuses a second reading while one is %s", (status) => {
      addJob({ status });
      expect(() => addJob({ flow: "syllabus" })).toThrow(/UNIQUE constraint failed/);
    });

    it("refuses a second reading while one waits for review", () => {
      addJob({ status: "awaiting_review", draft: {} });
      expect(() => addJob()).toThrow(/UNIQUE constraint failed/);
    });

    it.each(["failed", "completed", "discarded"] as const)("allows a new reading after one %s", (status) => {
      addJob({ status });
      expect(addJob().status).toBe("pending");
    });
  });
});

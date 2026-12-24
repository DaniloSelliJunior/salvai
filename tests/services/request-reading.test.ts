import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aiJobs, materials, terms, users } from "../../src/db/schema";
import { hasAcceptedAiPrivacy } from "../../src/db/users";
import { AI_MAX_FILE_BYTES } from "../../src/domain/ai-reading";
import { requestReading } from "../../src/services/request-reading";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
let materialId: string;
let termId: string;
const wake = vi.fn();
const now = new Date("2026-09-14T12:00:00Z");

beforeEach(() => {
  wake.mockClear();
  ctx = createTestDb();
  s = seed(ctx.db);
  termId = s.term().id;
  materialId = s.material(termId).id;
});
afterEach(() => ctx.cleanup());

const ask = (values: Partial<Parameters<typeof requestReading>[1]> = {}) =>
  requestReading(ctx.db, { userId: s.userId, materialId, flow: "syllabus", acceptPrivacy: true, configured: true, ...values }, now, wake);
const jobs = () => ctx.db.select().from(aiJobs).all();
const change = (values: Partial<typeof materials.$inferInsert>) =>
  ctx.db.update(materials).set(values).where(eq(materials.id, materialId)).run();

describe("requestReading", () => {
  it("queues the reading of a stored file and wakes the processor", () => {
    const result = ask();
    expect(result).toEqual({ ok: true, termId, jobId: jobs()[0].id });
    expect(jobs()).toMatchObject([{ materialId, flow: "syllabus", status: "pending", attempts: 0 }]);
    expect(wake).toHaveBeenCalledOnce();
  });

  it("asks for the privacy notice before the first reading only, saving nothing", () => {
    expect(ask({ acceptPrivacy: false })).toEqual({ ok: false, reason: "privacy_required" });
    expect(jobs()).toEqual([]);
    expect(hasAcceptedAiPrivacy(ctx.db, s.userId)).toBe(false);
    expect(ask({ acceptPrivacy: true }).ok).toBe(true);
    expect(hasAcceptedAiPrivacy(ctx.db, s.userId)).toBe(true);

    materialId = s.material(termId).id;
    expect(ask({ acceptPrivacy: false }).ok).toBe(true);
  });

  it.each(["pending", "running", "awaiting_review"] as const)("refuses while another reading is %s", (status) => {
    ctx.db.insert(aiJobs).values({ materialId, flow: "schedule", status, draft: {} }).run();
    expect(ask()).toEqual({ ok: false, reason: "already_open" });
    expect(jobs()).toHaveLength(1);
    expect(wake).not.toHaveBeenCalled();
    // The acceptance is undone with the rest.
    expect(hasAcceptedAiPrivacy(ctx.db, s.userId)).toBe(false);
  });

  it.each(["failed", "completed", "discarded"] as const)("reads again after a reading that is %s, which stays", (status) => {
    ctx.db.insert(aiJobs).values({ materialId, flow: "syllabus", status }).run();
    expect(ask().ok).toBe(true);
    expect(jobs().map((job) => job.status).sort()).toEqual([status, "pending"].sort());
  });

  it("refuses a file the AI does not take: above 14 MB or of another type", () => {
    change({ sizeBytes: AI_MAX_FILE_BYTES + 1 });
    expect(ask()).toEqual({ ok: false, reason: "not_readable" });
    change({ sizeBytes: AI_MAX_FILE_BYTES, mimeType: "text/plain" });
    expect(ask()).toEqual({ ok: false, reason: "not_readable" });
    change({ mimeType: "image/webp" });
    expect(ask().ok).toBe(true);
  });

  it("refuses without an AI provider", () => {
    expect(ask({ configured: false })).toEqual({ ok: false, reason: "not_configured" });
    expect(jobs()).toEqual([]);
  });

  it("does not find a file of another user", () => {
    const other = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
    expect(ask({ userId: other })).toEqual({ ok: false, reason: "not_found" });
    ctx.db.update(terms).set({ userId: other }).run();
    expect(ask()).toEqual({ ok: false, reason: "not_found" });
    expect(jobs()).toEqual([]);
  });
});

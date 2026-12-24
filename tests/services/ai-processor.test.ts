import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type FakeReply, FakeAiProvider, textReply } from "@/ai/fake-provider";
import { scheduleReplies, syllabusReplies } from "@/ai/fake-replies";
import { AiError, AiKeyRejectedError, type AiProvider } from "@/ai/provider";
import { AI_JOBS_LOCK, acquireAiJobsLock, createAiJob } from "@/db/ai-jobs";
import { UnconfiguredAiProvider } from "@/ai/unconfigured-provider";
import type { Db } from "@/db/open";
import { aiJobs, materials, processorLocks } from "@/db/schema";
import { MAX_DELAY_MS } from "@/domain/ai-retry";
import { AI_MAX_FILE_BYTES } from "@/domain/ai-reading";
import { createAiProcessor } from "@/services/ai-processor";
import { cancelReading } from "@/services/cancel-reading";
import { requestReading } from "@/services/request-reading";
import { MemoryStorage } from "../helpers/memory-storage";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const START = Date.UTC(2026, 9, 1, 12);
const TTL = 5 * 60_000;
// The file content: it must never reach a log or ai_jobs.error.
const SECRET = "CONTEUDO-SECRETO-DO-ARQUIVO";

let ctx: ReturnType<typeof createTestDb>;
let db: Db;
let storage: MemoryStorage;
let clock: { now: number };
let logs: string[];

beforeEach(() => {
  ctx = createTestDb();
  db = ctx.db;
  storage = new MemoryStorage();
  clock = { now: START };
  logs = [];
});
afterEach(() => ctx.cleanup());

// Same term and courses as the canned replies (src/ai/fake-replies.ts).
function setup() {
  const s = seed(db);
  const term = s.term("2026/2", "2026-08-03", "2026-12-11");
  const calc = s.course(term.id, "Cálculo I");
  const algo = s.course(term.id, "Algoritmos");
  return { s, term, calc, algo };
}

async function addJob(flow: "schedule" | "syllabus", termId: string, courseId: string | null = null) {
  const material = seed(db).material(termId, courseId);
  await storage.save(material.id, new TextEncoder().encode(`%PDF-1.7 ${SECRET}`));
  return createAiJob(db, material.id, flow, new Date(clock.now));
}

function processor(provider: AiProvider, ownerId = "A", extra: { sleeps?: number[] } = {}) {
  return createAiProcessor({
    db,
    storage,
    provider,
    ownerId,
    now: () => clock.now,
    // Never waits for real: moves the fake clock instead.
    sleep: async (ms) => {
      extra.sleeps?.push(ms);
      clock.now += ms;
    },
    random: () => 0.5,
    log: (message) => logs.push(message),
    lockTtlMs: TTL,
    idleMs: 10_000,
    timeoutMs: 50,
  });
}

const job = (id: string) => db.select().from(aiJobs).where(eq(aiJobs.id, id)).get()!;
const fake = (...replies: FakeReply[]) => new FakeAiProvider(replies);

describe("AI processor", () => {
  it("reads a schedule into a draft waiting for review", async () => {
    const { term, calc, algo } = setup();
    const created = await addJob("schedule", term.id);
    const provider = fake(textReply(scheduleReplies.good));

    expect(await processor(provider).step()).toBe("processed");

    const saved = job(created.id);
    expect(saved).toMatchObject({ status: "awaiting_review", errorKind: null, error: null, attempts: 0 });
    const draft = saved.draft as { schemaVersion: number; flow: string; slots: { courseId: string }[] };
    expect(draft.schemaVersion).toBe(1);
    expect(draft.flow).toBe("schedule");
    expect(draft.slots.map((slot) => slot.courseId)).toEqual([calc.id, calc.id, algo.id]);
    // The file went whole (the storage streams it in pieces), with its type,
    // and the instructions carried the term courses.
    expect(new TextDecoder().decode(provider.requests[0].file!.bytes)).toBe(`%PDF-1.7 ${SECRET}`);
    expect(provider.requests[0].file!.mimeType).toBe("application/pdf");
    expect(provider.requests[0].instructions).toContain('"Cálculo I"');
    expect(provider.requests[0].instructions).toContain('"Algoritmos"');
  });

  it("marks a read slot that conflicts with one already saved", async () => {
    const { s, term, calc } = setup();
    s.slot(calc.id, { weekday: 1, startTime: "09:00", endTime: "11:00" });
    const created = await addJob("schedule", term.id);
    await processor(fake(textReply(scheduleReplies.good))).step();
    const draft = job(created.id).draft as { slots: { flags: { code: string }[] }[] };
    expect(draft.slots[0].flags.map((flag) => flag.code)).toEqual(["conflict"]);
  });

  it("a file moved while it is read: the draft follows it to the new course", async () => {
    const { term, calc, algo } = setup();
    const created = await addJob("syllabus", term.id, calc.id);
    const moving: AiProvider = {
      generate: async () => {
        db.update(materials).set({ courseId: algo.id }).run();
        return syllabusReplies.good;
      },
    };
    await processor(moving).step();
    expect(job(created.id).draft).toMatchObject({ courseId: algo.id });
  });

  it("reads a syllabus sent to a course", async () => {
    const { term, calc } = setup();
    const created = await addJob("syllabus", term.id, calc.id);
    await processor(fake(textReply(syllabusReplies.good))).step();
    const saved = job(created.id);
    expect(saved.status).toBe("awaiting_review");
    expect((saved.draft as { courseId: string }).courseId).toBe(calc.id);
  });

  it("takes one reading per step, oldest first, and goes idle", async () => {
    const { term } = setup();
    const first = await addJob("schedule", term.id);
    clock.now += 1000;
    const second = await addJob("syllabus", term.id);
    const p = processor(fake(textReply(scheduleReplies.good), textReply(syllabusReplies.good)));

    expect(await p.step()).toBe("processed");
    expect(job(first.id).status).toBe("awaiting_review");
    expect(job(second.id).status).toBe("pending");
    expect(await p.step()).toBe("processed");
    expect(job(second.id).status).toBe("awaiting_review");
    expect(await p.step()).toBe("idle");
  });

  describe("cancelling", () => {
    // What "Cancelar leitura" does, with this processor behind the bridge.
    const cancel = (p: ReturnType<typeof processor>, jobId: string) =>
      cancelReading(db, seed(db).userId, jobId, new Date(clock.now), p.cancel);
    // Until the provider has been called.
    const called = (provider: FakeAiProvider, times = 1) =>
      vi.waitFor(() => expect(provider.requests).toHaveLength(times), { interval: 1 });

    it("in the queue: the AI is never called and the file stays", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const provider = fake();
      const p = processor(provider);
      expect(cancel(p, created.id)).toMatchObject({ ok: true, material: { id: created.materialId } });
      expect(await p.step()).toBe("idle");
      expect(provider.requests).toHaveLength(0);
      expect(job(created.id)).toMatchObject({ status: "discarded", draft: null });
      expect(db.select().from(materials).all()).toHaveLength(1);
      await expect(storage.read(created.materialId)).resolves.toBeTruthy();
    });

    it("waiting for a new attempt: it does not come back when the time comes", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const provider = fake({ type: "error", kind: "rate_limit" });
      const p = processor(provider);
      await p.step();
      cancel(p, created.id);
      clock.now += MAX_DELAY_MS;
      expect(await p.step()).toBe("idle");
      expect(provider.requests).toHaveLength(1);
      expect(job(created.id).status).toBe("discarded");
    });

    it("during the call: the call is let go, nothing is saved, and the next one starts at once", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      clock.now += 1;
      const next = await addJob("syllabus", term.id);
      // The first one would never answer: only the cancel gets past it.
      const provider = fake({ type: "hang" }, textReply(syllabusReplies.good));
      const p = createAiProcessor({
        db,
        storage,
        provider,
        ownerId: "A",
        now: () => clock.now,
        sleep: async () => stop.abort(), // the queue is empty
        random: () => 0.5,
        log: (message) => logs.push(message),
      });
      const stop = new AbortController();
      const running = p.run(stop.signal);
      await called(provider);
      expect(job(created.id).status).toBe("running");
      expect(cancel(p, created.id)).toMatchObject({ ok: true });
      await running;

      expect(provider.requests[0].signal.aborted).toBe(true);
      expect(job(created.id)).toMatchObject({ status: "discarded", draft: null, attempts: 0, error: null });
      expect(job(next.id).status).toBe("awaiting_review");
      expect(logs).toContain(`Processador de IA: leitura ${created.id} (schedule) cancelada; nada foi gravado.`);
      expect(logs.join("\n")).not.toContain("falhou");
    });

    it("the answer comes after: dropped, even from a provider that ignores the cancel", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      let answer: (text: string) => void = () => {};
      const slow: AiProvider = { generate: () => new Promise((resolve) => (answer = resolve)) };
      const generate = vi.spyOn(slow, "generate");
      const p = processor(slow);
      const step = p.step();
      await vi.waitFor(() => expect(generate).toHaveBeenCalled(), { interval: 1 });
      cancel(p, created.id);
      expect(await step).toBe("cancelled");
      answer(scheduleReplies.good);
      await Promise.resolve();
      expect(job(created.id)).toMatchObject({ status: "discarded", draft: null });
    });

    it("cancelled where another processor runs it: the answer is dropped when it comes", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      // No bridge: this processor only finds out when it goes to save.
      const slow: AiProvider = {
        async generate() {
          cancelReading(db, seed(db).userId, created.id, new Date(clock.now), () => {});
          return scheduleReplies.good;
        },
      };
      expect(await processor(slow).step()).toBe("cancelled");
      expect(job(created.id)).toMatchObject({ status: "discarded", draft: null });
    });

    it("the same file read again right away: the late answer of the first one does not touch it", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      let second = "";
      const slow: AiProvider = {
        async generate() {
          const { userId } = seed(db);
          cancelReading(db, userId, created.id, new Date(clock.now), () => {});
          const asked = requestReading(db, {
            userId,
            materialId: created.materialId,
            flow: "schedule",
            acceptPrivacy: true,
            configured: true,
          });
          if (asked.ok) second = asked.jobId;
          return scheduleReplies.good;
        },
      };
      expect(await processor(slow).step()).toBe("cancelled");
      expect(job(second)).toMatchObject({ status: "pending", draft: null });
    });

    it("cancelling another reading does not touch the call that is running", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      clock.now += 1;
      const other = await addJob("schedule", term.id);
      const provider = fake({ type: "hang" });
      const p = processor(provider);
      const step = p.step();
      await called(provider);
      cancel(p, other.id);
      expect(provider.requests[0].signal.aborted).toBe(false);
      cancel(p, created.id);
      expect(await step).toBe("cancelled");
    });

    it("too late, or someone else's: nothing changes and no call is let go", async () => {
      const { s, term } = setup();
      const created = await addJob("schedule", term.id);
      const abort = vi.fn();
      const now = new Date(clock.now);
      expect(cancelReading(db, crypto.randomUUID(), created.id, now, abort)).toEqual({ ok: false, reason: "not_found" });
      await processor(fake(textReply(scheduleReplies.good))).step();
      expect(cancelReading(db, s.userId, created.id, now, abort)).toEqual({ ok: false, reason: "not_active" });
      expect(job(created.id).status).toBe("awaiting_review");
      expect(abort).not.toHaveBeenCalled();
    });
  });

  describe("retries", () => {
    it.each(["rate_limit", "network", "server"] as const)(
      "retries %s with growing waits, then fails after 5 attempts",
      async (kind) => {
        const { term } = setup();
        const created = await addJob("schedule", term.id);
        const p = processor(fake(...Array.from({ length: 5 }, () => ({ type: "error", kind }) as FakeReply)));

        const waits: number[] = [];
        for (let attempt = 1; attempt <= 4; attempt++) {
          expect(await p.step()).toBe("processed");
          const saved = job(created.id);
          expect(saved).toMatchObject({ status: "pending", attempts: attempt, errorKind: kind });
          const wait = saved.nextAttemptAt!.getTime() - clock.now;
          waits.push(wait);
          // Not taken before it is due.
          clock.now += wait - 1;
          expect(await p.step()).toBe("idle");
          clock.now += 1;
        }
        expect(waits).toEqual([30_000, 60_000, 120_000, 240_000]);

        expect(await p.step()).toBe("processed");
        expect(job(created.id)).toMatchObject({ status: "failed", attempts: 5, errorKind: kind, nextAttemptAt: null });
      },
    );

    it("never waits more than 15 minutes", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      db.update(aiJobs).set({ attempts: 3 }).where(eq(aiJobs.id, created.id)).run();
      // random 0.999 and attempt 4: 240 s * 1.2 is still under the cap, so
      // push the base up through the attempts already made.
      const p = createAiProcessor({
        db,
        storage,
        provider: fake({ type: "error", kind: "server" }),
        ownerId: "A",
        now: () => clock.now,
        sleep: async () => {},
        random: () => 0.999999,
        log: () => {},
      });
      await p.step();
      const wait = job(created.id).nextAttemptAt!.getTime() - clock.now;
      expect(wait).toBeLessThanOrEqual(MAX_DELAY_MS);
      expect(wait).toBe(288_000);
    });

    it("turns a hung provider into a network error, without waiting for real", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      // The 50 ms limit runs on Vitest's fake timers: nothing waits for real.
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        const running = processor(fake({ type: "hang", ignoreAbort: true })).step();
        await vi.advanceTimersByTimeAsync(50);
        expect(await running).toBe("processed");
      } finally {
        vi.useRealTimers();
      }
      expect(job(created.id)).toMatchObject({ status: "pending", attempts: 1, errorKind: "network" });
    });

    it("sends a permanent error straight to failed", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      await processor(fake({ type: "error", kind: "permanent", message: "chave inválida" })).step();
      expect(job(created.id)).toMatchObject({
        status: "failed",
        attempts: 0,
        errorKind: "permanent",
        error: "O provedor de IA recusou o pedido.",
      });
    });

    it("says the AI reading is not configured yet, instead of a refusal", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      await processor(new UnconfiguredAiProvider()).step();
      expect(job(created.id)).toMatchObject({
        status: "failed",
        attempts: 0,
        errorKind: "permanent",
        error: "A leitura por IA ainda não está configurada.",
      });
    });

    it("says the key was not accepted, with its own fixed message", async () => {
      const { term } = setup();
      const created = await addJob("syllabus", term.id);
      const rejecting: AiProvider = { generate: () => Promise.reject(new AiKeyRejectedError()) };
      await processor(rejecting).step();
      expect(job(created.id)).toMatchObject({
        status: "failed",
        attempts: 0,
        errorKind: "permanent",
        error: "A chave da IA não foi aceita pelo Google.",
      });
    });

    it("fails at once when the quota of the day is over, with the wait in hours", async () => {
      const { term } = setup();
      const created = await addJob("syllabus", term.id);
      await processor(fake({ type: "daily_limit", retryAfterMs: 39_851_000 })).step();
      expect(job(created.id)).toMatchObject({
        status: "failed",
        attempts: 0,
        nextAttemptAt: null,
        errorKind: "permanent",
        error: "O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 12 h).",
      });
    });

    it("fails at once on the daily limit without a wait, with no number", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      await processor(fake({ type: "daily_limit" })).step();
      expect(job(created.id)).toMatchObject({
        status: "failed",
        error: "O limite diário da IA acabou. Tente de novo mais tarde.",
      });
    });

    it("gives an answer out of format one more try, then sends it to manual entry", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const p = processor(fake(textReply(scheduleReplies.brokenJson), textReply(scheduleReplies.missingRequired)));

      await p.step();
      expect(job(created.id)).toMatchObject({ status: "pending", invalidResponses: 1, errorKind: "invalid_response" });
      expect(job(created.id).nextAttemptAt!.getTime()).toBe(clock.now); // right away
      await p.step();
      expect(job(created.id)).toMatchObject({ status: "failed", invalidResponses: 2, errorKind: "invalid_response" });
    });

    it("clears the error when the second try comes in format", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const p = processor(fake(textReply(scheduleReplies.brokenJson), textReply(scheduleReplies.good)));
      await p.step();
      await p.step();
      expect(job(created.id)).toMatchObject({ status: "awaiting_review", errorKind: null, error: null });
    });

    it("refuses a file above 14 MB without calling the provider", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      db.update(materials).set({ sizeBytes: AI_MAX_FILE_BYTES + 1 }).where(eq(materials.id, created.materialId)).run();
      const provider = fake();
      await processor(provider).step();
      expect(provider.requests).toHaveLength(0);
      expect(job(created.id)).toMatchObject({ status: "failed", errorKind: "permanent" });
      expect(job(created.id).error).toMatch(/grande demais/i);
    });

    it("fails a reading whose file is missing, without calling the provider", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      await storage.delete(created.materialId);
      const provider = fake();
      await processor(provider).step();
      expect(provider.requests).toHaveLength(0);
      expect(job(created.id)).toMatchObject({ status: "failed", errorKind: "permanent" });
    });
  });

  describe("lock", () => {
    it("lets a single processor take readings, and a second one only after the lock expires", async () => {
      const { term } = setup();
      const first = await addJob("schedule", term.id);
      const a = processor(fake(textReply(scheduleReplies.good)), "A");
      const b = processor(fake(textReply(syllabusReplies.good), textReply(scheduleReplies.good)), "B");

      expect(await a.step()).toBe("processed");
      const second = await addJob("syllabus", term.id);
      // A holds a valid lock: B takes nothing.
      expect(await b.step()).toBe("locked");
      expect(job(second.id).status).toBe("pending");

      // A stops renewing (crashed). Just before expiry, still locked.
      clock.now += TTL - 1;
      expect(await b.step()).toBe("locked");
      clock.now += 1;
      expect(await b.step()).toBe("processed");
      expect(job(second.id).status).toBe("awaiting_review");
      expect(db.select().from(processorLocks).get()).toMatchObject({ name: AI_JOBS_LOCK, ownerId: "B" });
      expect(job(first.id).status).toBe("awaiting_review");
    });

    it("renews the lock on every step", async () => {
      setup();
      const a = processor(fake(), "A");
      expect(await a.step()).toBe("idle");
      clock.now += TTL - 1000;
      expect(await a.step()).toBe("idle");
      expect(db.select().from(processorLocks).get()!.expiresAt.getTime()).toBe(clock.now + TTL);
    });

    it("sends readings left running back to pending when it takes the lock", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      // A took the lock and crashed in the middle of a reading.
      acquireAiJobsLock(db, { ownerId: "A", now: clock.now, ttlMs: TTL });
      db.update(aiJobs).set({ status: "running" }).where(eq(aiJobs.id, created.id)).run();

      const b = processor(fake(textReply(scheduleReplies.good)), "B");
      expect(await b.step()).toBe("locked");
      expect(job(created.id).status).toBe("running"); // A's lock is still valid

      clock.now += TTL;
      // Taking the lock requeues it with one more attempt and the usual wait.
      expect(await b.step()).toBe("idle");
      expect(job(created.id)).toMatchObject({
        status: "pending",
        attempts: 1,
        errorKind: "network",
        error: "A leitura foi interrompida no meio (o app reiniciou).",
      });
      expect(job(created.id).nextAttemptAt!.getTime()).toBe(clock.now + 30_000);
      expect(logs).toContain("Processador de IA: trava obtida; 1 leitura(s) interrompida(s) voltaram para a fila.");

      clock.now += 30_000;
      expect(await b.step()).toBe("processed");
      expect(job(created.id)).toMatchObject({ status: "awaiting_review", errorKind: null, error: null });
    });

    it("fails a reading interrupted five times", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      // Each processor takes the reading and dies; the next one takes over.
      for (let crash = 1; crash <= 5; crash++) {
        const owner = `P${crash}`;
        acquireAiJobsLock(db, { ownerId: owner, now: clock.now, ttlMs: TTL });
        db.update(aiJobs).set({ status: "running" }).where(eq(aiJobs.id, created.id)).run();
        clock.now += TTL;
      }
      const last = processor(fake(), "last");
      expect(await last.step()).toBe("idle");
      expect(job(created.id)).toMatchObject({ status: "failed", attempts: 5, errorKind: "network", nextAttemptAt: null });
      expect(logs).toContain(
        "Processador de IA: 1 leitura(s) interrompida(s) cinco vezes foram para o cadastro manual.",
      );
    });

    it("counts an interruption together with the other failures", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      db.update(aiJobs).set({ attempts: 4, status: "running" }).where(eq(aiJobs.id, created.id)).run();
      await processor(fake(), "A").step();
      expect(job(created.id)).toMatchObject({ status: "failed", attempts: 5 });
    });

    it("discards the result of a processor that lost the lock during the call", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      // The provider call outlives the lock: by the time it answers, B took over.
      const slow: AiProvider = {
        async generate() {
          clock.now += TTL + 1;
          acquireAiJobsLock(db, { ownerId: "B", now: clock.now, ttlMs: TTL });
          return scheduleReplies.good;
        },
      };
      expect(await processor(slow, "A").step()).toBe("lost_lock");
      // B's takeover put the reading back in the queue; A's answer was not saved.
      expect(job(created.id)).toMatchObject({ status: "pending", draft: null });
    });

    it("keeps the answer when the lock expired during the call and nobody took it", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      let calls = 0;
      // The notebook slept for 20 minutes in the middle of the call.
      const suspended: AiProvider = {
        async generate() {
          calls++;
          clock.now += 20 * 60_000;
          return scheduleReplies.good;
        },
      };
      expect(await processor(suspended, "A").step()).toBe("processed");
      expect(job(created.id)).toMatchObject({ status: "awaiting_review", attempts: 0 });
      expect(calls).toBe(1);
    });
  });

  describe("a result that could not be saved", () => {
    // Refuses to save any result, as a full disk would, until dropped.
    const breakSaving = () =>
      db.$client.exec(`CREATE TRIGGER no_save BEFORE UPDATE ON ai_jobs WHEN old.status = 'running' AND new.status <> 'pending'
        BEGIN SELECT RAISE(ABORT, 'disk full'); END`);
    const fixSaving = () => db.$client.exec("DROP TRIGGER no_save");

    it("goes back to the queue with one more attempt and is read again", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const p = processor(fake(textReply(scheduleReplies.good), textReply(scheduleReplies.good)));
      breakSaving();
      expect(await p.step()).toBe("save_failed");
      expect(job(created.id).status).toBe("running");
      fixSaving();

      // The same processor, still holding its lock, puts it back in the queue.
      expect(await p.step()).toBe("idle");
      expect(job(created.id)).toMatchObject({
        status: "pending",
        attempts: 1,
        errorKind: "network",
        error: "A leitura foi interrompida no meio (o app não conseguiu gravar o resultado).",
      });
      clock.now += 30_000;
      expect(await p.step()).toBe("processed");
      expect(job(created.id)).toMatchObject({ status: "awaiting_review", error: null });
    });

    it("counts in the five attempts, so it never loops spending the quota", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      db.update(aiJobs).set({ attempts: 4 }).where(eq(aiJobs.id, created.id)).run();
      const p = processor(fake(textReply(scheduleReplies.good)));
      breakSaving();
      expect(await p.step()).toBe("save_failed");
      fixSaving();
      expect(await p.step()).toBe("idle");
      expect(job(created.id)).toMatchObject({ status: "failed", attempts: 5 });
    });

    it("does not hold back the other readings", async () => {
      const { term } = setup();
      const stuck = await addJob("schedule", term.id);
      clock.now += 1000;
      const next = await addJob("syllabus", term.id);
      const p = processor(fake(textReply(scheduleReplies.good), textReply(syllabusReplies.good)));
      breakSaving();
      await p.step();
      fixSaving();
      expect(await p.step()).toBe("processed");
      expect(job(next.id).status).toBe("awaiting_review");
      expect(job(stuck.id).status).toBe("pending");
    });
  });

  describe("run loop", () => {
    it("survives a database error while looking for the next reading", async () => {
      setup();
      const controller = new AbortController();
      const sleeps: number[] = [];
      const p = createAiProcessor({
        db,
        storage,
        provider: fake(),
        ownerId: "A",
        now: () => clock.now,
        sleep: async (ms) => {
          sleeps.push(ms);
          if (sleeps.length === 1) db.$client.exec("ALTER TABLE ai_jobs_away RENAME TO ai_jobs");
          else controller.abort();
        },
        random: () => 0.5,
        log: (message) => logs.push(message),
      });
      db.$client.exec("ALTER TABLE ai_jobs RENAME TO ai_jobs_away");
      await p.run(controller.signal);
      expect(sleeps).toEqual([10_000, 10_000]);
    });

    it("processes, sleeps until the next reading is due and stops on abort", async () => {
      const { term } = setup();
      const created = await addJob("schedule", term.id);
      const controller = new AbortController();
      const sleeps: number[] = [];
      const provider = fake({ type: "error", kind: "server" }, textReply(scheduleReplies.good));
      const p = createAiProcessor({
        db,
        storage,
        provider,
        ownerId: "A",
        now: () => clock.now,
        sleep: async (ms) => {
          sleeps.push(ms);
          clock.now += ms;
          if (sleeps.length === 3) controller.abort();
        },
        random: () => 0.5,
        log: (message) => logs.push(message),
        idleMs: 20_000,
      });

      await p.run(controller.signal);

      // Fails (retry due in 30 s), sleeps 20 s (idle), then only the 10 s
      // left until the retry, processes it, and sleeps 20 s with nothing due.
      expect(sleeps).toEqual([20_000, 10_000, 20_000]);
      expect(job(created.id).status).toBe("awaiting_review");
      // The lock is released on stop, so the next start takes it at once.
      expect(db.select().from(processorLocks).all()).toEqual([]);
    });
  });

  describe("wake", () => {
    // A sleep that only ends when its signal aborts: without wake(), the
    // loop would never take the reading created during it.
    const sleepUntilAborted = (sleeps: number[]) => (ms: number, signal: AbortSignal) => {
      sleeps.push(ms);
      return new Promise<void>((resolve) => {
        if (signal.aborted) resolve();
        else signal.addEventListener("abort", () => resolve(), { once: true });
      });
    };

    it("cuts the idle sleep short, so a new reading starts at once", async () => {
      const { term } = setup();
      const controller = new AbortController();
      const sleeps: number[] = [];
      const p = createAiProcessor({
        db,
        storage,
        provider: new UnconfiguredAiProvider(),
        ownerId: "A",
        now: () => clock.now,
        sleep: sleepUntilAborted(sleeps),
        random: () => 0.5,
        log: (message) => {
          logs.push(message);
          if (message.includes("falhou")) controller.abort();
        },
      });

      const running = p.run(controller.signal);
      await vi.waitFor(() => expect(sleeps).toHaveLength(1));
      const created = await addJob("syllabus", term.id);
      p.wake();
      await running;

      expect(sleeps).toEqual([10_000]);
      expect(job(created.id)).toMatchObject({ status: "failed", error: "A leitura por IA ainda não está configurada." });
    });

    it("skips the next sleep when woken during a step, so the call is not lost", async () => {
      setup();
      const controller = new AbortController();
      const sleptAfterStep: number[] = [];
      let steps = 0;
      const p = createAiProcessor({
        db,
        storage,
        provider: new UnconfiguredAiProvider(),
        ownerId: "A",
        now: () => clock.now,
        sleep: async () => {
          sleptAfterStep.push(steps);
        },
        // Called once per step, while renewing the lock: the first step is
        // woken in the middle; the second one stops the loop.
        random: () => {
          steps++;
          if (steps === 1) p.wake();
          if (steps === 2) controller.abort();
          return 0.5;
        },
        log: (message) => logs.push(message),
      });

      await p.run(controller.signal);
      // No sleep between the two steps; the only one comes after the loop
      // was stopped, and ends at once.
      expect(steps).toBe(2);
      expect(sleptAfterStep).toEqual([2]);
    });
  });

  it("logs which model answered each reading (and which were tried), and nothing more", async () => {
    const { term } = setup();
    const added = await addJob("syllabus", term.id);
    const provider = fake({
      ...textReply(syllabusReplies.good),
      attempts: [
        { model: "gemini-3.8-flash", outcome: "daily_limit", httpStatus: 429 },
        { model: "gemini-helium", outcome: "answered" },
      ],
    });
    await processor(provider).step();
    expect(logs).toContain(`Processador de IA: leitura ${added.id} (syllabus): modelo gemini-3.8-flash bateu o limite diário.`);
    expect(logs).toContain(`Processador de IA: leitura ${added.id} (syllabus): modelo gemini-helium respondeu.`);
    // The model's name goes to the log only, never to the database.
    expect(JSON.stringify(job(added.id))).not.toContain("gemini");
  });

  it("never logs or saves the file content or the raw AI answer", async () => {
    const { term } = setup();
    const broken = await addJob("schedule", term.id);
    const provider = fake(
      textReply(`{"slots": "${SECRET}`),
      { type: "error", kind: "server", message: SECRET },
    );
    const p = processor(provider);
    await p.step();
    clock.now = job(broken.id).nextAttemptAt!.getTime();
    await p.step();

    const saved = job(broken.id);
    expect(saved.error).not.toContain(SECRET);
    expect(saved.error).toBe("O provedor de IA teve um erro no servidor.");
    expect(logs.join("\n")).not.toContain(SECRET);
    expect(logs.join("\n")).not.toContain("slots");
  });

  it("says which fields were out of the format, and never what they had", async () => {
    const { term } = setup();
    const added = await addJob("syllabus", term.id);
    const wrong = { assessments: [{ name: "P1" }, { name: SECRET.repeat(40), kind: SECRET, page: SECRET, [SECRET]: 1 }], [SECRET]: SECRET };
    await processor(fake(textReply(JSON.stringify(wrong)))).step();
    const line = logs.find((text) => text.includes("fora do formato"));
    expect(line).toBe(
      `Processador de IA: leitura ${added.id} (syllabus): resposta fora do formato ` +
        "(assessments.1.name: too_big; assessments.1.kind: invalid_value; assessments.1.page: invalid_type).",
    );
    expect(logs.join("\n")).not.toContain(SECRET);
    expect(job(added.id).error).not.toContain("assessments");
  });

  it("keeps a reading whose rule came out of the format, saying which fields failed", async () => {
    const { term } = setup();
    const added = await addJob("syllabus", term.id);
    const answer = { assessments: [{ name: "P1" }], rule: { components: [{ name: "MP", weightText: 0.75, [SECRET]: SECRET }], notes: SECRET.repeat(100) } };
    await processor(fake(textReply(JSON.stringify(answer)))).step();
    expect(job(added.id)).toMatchObject({ status: "awaiting_review", draft: { response: { rule: null } } });
    expect(logs.find((text) => text.includes("fora do formato"))).toBe(
      `Processador de IA: leitura ${added.id} (syllabus): regra de média fora do formato ` +
        "(components.0.weightText: invalid_type; notes: too_big); a leitura segue sem ela.",
    );
    expect(logs.join("\n")).not.toContain(SECRET);
  });

  it("never logs or saves the provider's detail, which only ai:check reads", async () => {
    const { term } = setup();
    const refused = await addJob("syllabus", term.id);
    clock.now += 1000; // oldest first: the refusal, then the rejected key
    const rejected = await addJob("schedule", term.id);
    const detail = `Request contains an invalid argument: ${SECRET}`;
    const provider: AiProvider = {
      generate: vi
        .fn()
        .mockRejectedValueOnce(new AiError("permanent", "O provedor de IA recusou o pedido (400).", { httpStatus: 400, detail }))
        .mockRejectedValueOnce(new AiKeyRejectedError(403, detail)),
    };
    const p = processor(provider);
    await p.step();
    await p.step();

    for (const id of [refused.id, rejected.id]) {
      const saved = job(id);
      expect(saved.status).toBe("failed");
      expect(JSON.stringify(saved)).not.toContain(SECRET);
      expect(JSON.stringify(saved)).not.toContain("invalid argument");
    }
    expect(job(refused.id).error).toBe("O provedor de IA recusou o pedido.");
    expect(job(rejected.id).error).toBe("A chave da IA não foi aceita pelo Google.");
    expect(logs.join("\n")).not.toContain(SECRET);
    expect(logs.join("\n")).not.toContain("invalid argument");
  });
});

import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { INTERRUPTED_MESSAGE, NOT_SAVED_MESSAGE, type RetryDecision, decideAfterFailure } from "@/domain/ai-retry";
import type { Db } from "./open";
import { type AiJobErrorKind, type AiJobFlow, type AiJobStatus, AI_JOB_ERROR_MAX, aiJobs, materials, processorLocks, terms } from "./schema";
import type { Tx } from "./lessons";

// AI readings (ai_jobs) and the lock that lets a single processor take them
// (docs/especificacao.md, section 11.3). Every function is one synchronous transaction.

export const AI_JOBS_LOCK = "ai_jobs";

// `now` orders the queue (oldest first); tests pass their fake clock.
export function createAiJob(db: Db, materialId: string, flow: AiJobFlow, now = new Date()) {
  return db.insert(aiJobs).values({ materialId, flow, createdAt: now, updatedAt: now }).returning().get();
}

export type LockRequest = {
  ownerId: string;
  now: number;
  ttlMs: number;
  random?: number;
  // The caller is not reading anything now: a reading still "running" is one
  // of its own whose result could not be saved.
  betweenReadings?: boolean;
};

const lockHeld = (tx: Tx, ownerId: string, now: number) => {
  const lock = tx.select().from(processorLocks).where(eq(processorLocks.name, AI_JOBS_LOCK)).get();
  return lock !== undefined && lock.ownerId === ownerId && lock.expiresAt.getTime() > now;
};

// Takes or renews the lock. Another owner's lock is respected while it is
// valid; once it expires (its processor died or stalled), it can be taken.
// When the lock changes hands, readings left "running" go back to "pending"
// with one more attempt (5 at most, then "falhou"): whoever was running them
// is gone. A renewal does not touch them, since the running reading is this
// processor's own, unless it says it is between readings. The owner renews
// even an expired lock: if nobody took it (the notebook was suspended in the
// middle of a call), the reading is still its own and its answer counts.
export function acquireAiJobsLock(
  db: Db,
  { ownerId, now, ttlMs, random = 0.5, betweenReadings = false }: LockRequest,
): { held: boolean; fresh: boolean; requeued: number; failed: number } {
  return db.transaction(
    (tx) => {
      const lock = tx.select().from(processorLocks).where(eq(processorLocks.name, AI_JOBS_LOCK)).get();
      const expiresAt = new Date(now + ttlMs);
      if (lock?.ownerId === ownerId) {
        tx.update(processorLocks).set({ expiresAt }).where(eq(processorLocks.name, AI_JOBS_LOCK)).run();
        const counts = betweenReadings ? requeueRunningIn(tx, now, random, NOT_SAVED_MESSAGE) : { requeued: 0, failed: 0 };
        return { held: true, fresh: false, ...counts };
      }
      if (lock && lock.expiresAt.getTime() > now) return { held: false, fresh: false, requeued: 0, failed: 0 };

      tx.insert(processorLocks)
        .values({ name: AI_JOBS_LOCK, ownerId, acquiredAt: new Date(now), expiresAt })
        .onConflictDoUpdate({
          target: processorLocks.name,
          set: { ownerId, acquiredAt: new Date(now), expiresAt },
        })
        .run();
      return { held: true, fresh: true, ...requeueRunningIn(tx, now, random, INTERRUPTED_MESSAGE) };
    },
    { behavior: "immediate" },
  );
}

// Readings left "running" go back to the queue as one more failed attempt.
function requeueRunningIn(tx: Tx, now: number, random: number, message: string): { requeued: number; failed: number } {
  let requeued = 0;
  let failed = 0;
  const interrupted = tx
    .select({ id: aiJobs.id, attempts: aiJobs.attempts, invalidResponses: aiJobs.invalidResponses })
    .from(aiJobs)
    .where(eq(aiJobs.status, "running"))
    .all();
  for (const job of interrupted) {
    const decision = decideAfterFailure(job, "network", now, random);
    tx.update(aiJobs)
      .set({
        status: decision.status,
        attempts: decision.attempts,
        nextAttemptAt: decision.nextAttemptAt === null ? null : new Date(decision.nextAttemptAt),
        errorKind: "network",
        error: message,
        updatedAt: new Date(now),
      })
      .where(eq(aiJobs.id, job.id))
      .run();
    if (decision.status === "pending") requeued++;
    else failed++;
  }
  return { requeued, failed };
}

export function releaseAiJobsLock(db: Db, ownerId: string) {
  db.delete(processorLocks)
    .where(and(eq(processorLocks.name, AI_JOBS_LOCK), eq(processorLocks.ownerId, ownerId)))
    .run();
}

export type ClaimedJob = {
  id: string;
  flow: AiJobFlow;
  attempts: number;
  invalidResponses: number;
  materialId: string;
  termId: string;
  courseId: string | null;
  mimeType: string;
  sizeBytes: number;
};

// The next reading due (oldest first), now marked "running". Only for the
// lock holder: a processor that lost the lock takes nothing.
export function claimNextAiJob(db: Db, ownerId: string, now: number): ClaimedJob | null {
  return db.transaction(
    (tx) => {
      if (!lockHeld(tx, ownerId, now)) return null;
      const job = tx
        .select({
          id: aiJobs.id,
          flow: aiJobs.flow,
          attempts: aiJobs.attempts,
          invalidResponses: aiJobs.invalidResponses,
          materialId: materials.id,
          termId: materials.termId,
          courseId: materials.courseId,
          mimeType: materials.mimeType,
          sizeBytes: materials.sizeBytes,
        })
        .from(aiJobs)
        .innerJoin(materials, eq(materials.id, aiJobs.materialId))
        .where(
          and(
            eq(aiJobs.status, "pending"),
            or(isNull(aiJobs.nextAttemptAt), lte(aiJobs.nextAttemptAt, new Date(now))),
          ),
        )
        .orderBy(asc(aiJobs.createdAt), asc(aiJobs.id))
        .limit(1)
        .get();
      if (!job) return null;
      tx.update(aiJobs).set({ status: "running", updatedAt: new Date(now) }).where(eq(aiJobs.id, job.id)).run();
      return job;
    },
    { behavior: "immediate" },
  );
}

export type JobOutcome =
  | { status: "awaiting_review"; draft: unknown }
  | (RetryDecision & { errorKind: AiJobErrorKind; error: string });

// Saves the result of a run. Refused (false) when this processor no longer
// holds the lock or the reading is no longer "running": another processor
// took over, and its run is the one that counts, or the student cancelled it.
export function finishAiJob(db: Db, ownerId: string, jobId: string, now: number, outcome: JobOutcome): boolean {
  return db.transaction(
    (tx) => {
      if (!lockHeld(tx, ownerId, now)) return false;
      const values =
        outcome.status === "awaiting_review"
          ? { status: outcome.status, draft: outcome.draft, errorKind: null, error: null, nextAttemptAt: null }
          : {
              status: outcome.status,
              attempts: outcome.attempts,
              invalidResponses: outcome.invalidResponses,
              nextAttemptAt: outcome.nextAttemptAt === null ? null : new Date(outcome.nextAttemptAt),
              errorKind: outcome.errorKind,
              error: outcome.error.slice(0, AI_JOB_ERROR_MAX),
            };
      const result = tx
        .update(aiJobs)
        .set({ ...values, updatedAt: new Date(now) })
        .where(and(eq(aiJobs.id, jobId), eq(aiJobs.status, "running")))
        .run();
      return result.changes === 1;
    },
    { behavior: "immediate" },
  );
}

// When the next pending reading is due (ms), or null when there is none.
export function nextAiJobDueAt(db: Db): number | null {
  const row = db
    .select({ due: sql<number | null>`min(coalesce(${aiJobs.nextAttemptAt}, 0))` })
    .from(aiJobs)
    .where(inArray(aiJobs.status, ["pending"]))
    .get();
  return row?.due ?? null;
}

export type MaterialReading = { jobId: string; status: AiJobStatus; flow: AiJobFlow; error: string | null };

// The latest reading of each material, for the status badge of the list.
// A material may have older readings (failed or discarded, then asked
// again); only the newest one tells where it stands.
export function latestReadings(db: Db, materialIds: string[]): Map<string, MaterialReading> {
  const latest = new Map<string, MaterialReading>();
  if (materialIds.length === 0) return latest;
  const rows = db
    .select({ materialId: aiJobs.materialId, jobId: aiJobs.id, status: aiJobs.status, flow: aiJobs.flow, error: aiJobs.error })
    .from(aiJobs)
    .where(inArray(aiJobs.materialId, materialIds))
    .orderBy(asc(aiJobs.createdAt), asc(aiJobs.id))
    .all();
  for (const { materialId, ...reading } of rows) latest.set(materialId, reading);
  return latest;
}

// The materials with their latest reading (or null), in the same order.
export function withReadings<T extends { id: string }>(db: Db, list: T[]): (T & { reading: MaterialReading | null })[] {
  const readings = latestReadings(db, list.map((m) => m.id));
  return list.map((m) => ({ ...m, reading: readings.get(m.id) ?? null }));
}

export type UserReading = {
  job: typeof aiJobs.$inferSelect;
  material: typeof materials.$inferSelect;
  term: typeof terms.$inferSelect;
};

// A reading, its material and term, only if the term belongs to the user
// (the review screen and its actions). Unknown or someone else's: undefined.
export function findUserReading(db: Db, userId: string, jobId: string): UserReading | undefined {
  return db
    .select({ job: aiJobs, material: materials, term: terms })
    .from(aiJobs)
    .innerJoin(materials, eq(materials.id, aiJobs.materialId))
    .innerJoin(terms, eq(terms.id, materials.termId))
    .where(and(eq(aiJobs.id, jobId), eq(terms.userId, userId)))
    .get();
}

// Moves a reading from `from` to `to`, only if it is still in `from`
// (another tab may have confirmed or discarded it). Inside an open
// transaction, so the confirmation closes the reading with what it saves.
export function closeReadingIn(tx: Tx, jobId: string, from: AiJobStatus, to: AiJobStatus, now = new Date()): boolean {
  const result = tx
    .update(aiJobs)
    .set({ status: to, updatedAt: now })
    .where(and(eq(aiJobs.id, jobId), eq(aiJobs.status, from)))
    .run();
  return result.changes === 1;
}

// "Cancelar leitura": in the queue or running, it becomes "discarded". False
// when it is neither any more (the answer came first, or another tab did it).
export function cancelAiJob(db: Db, jobId: string, now: Date): boolean {
  return db.transaction(
    (tx) => closeReadingIn(tx, jobId, "pending", "discarded", now) || closeReadingIn(tx, jobId, "running", "discarded", now),
    { behavior: "immediate" },
  );
}

// Whether a reading was cancelled while it ran (or its file is gone): the
// processor tells it from a lost lock.
export function wasCancelled(db: Db, jobId: string): boolean {
  const job = db.select({ status: aiJobs.status }).from(aiJobs).where(eq(aiJobs.id, jobId)).get();
  return job === undefined || job.status === "discarded";
}

export function closeReading(db: Db, jobId: string, from: AiJobStatus, to: AiJobStatus): boolean {
  return db.transaction((tx) => closeReadingIn(tx, jobId, from, to), { behavior: "immediate" });
}

// The course a plan was confirmed for, kept inside its draft: the rule copied
// from the plan belongs to it even when no assessment came from the plan.
// Null in a reading confirmed before this was kept.
export const confirmedCourseId = sql<string | null>`json_extract(${aiJobs.draft}, '$.confirmedCourseId')`;

export function setConfirmedCourseIn(tx: Tx, jobId: string, courseId: string) {
  tx.update(aiJobs)
    .set({ draft: sql`json_set(${aiJobs.draft}, '$.confirmedCourseId', ${courseId})` })
    .where(eq(aiJobs.id, jobId))
    .run();
}

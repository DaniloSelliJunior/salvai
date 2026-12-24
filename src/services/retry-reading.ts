import { and, eq } from "drizzle-orm";
import { findUserReading } from "../db/ai-jobs";
import type { Db } from "../db/open";
import { aiJobs } from "../db/schema";
import { isUniqueViolation } from "../db/terms";
import { wakeAiProcessor } from "./ai-wake";

export type RetryResult =
  | { ok: true; material: { id: string; termId: string; courseId: string | null } }
  | { ok: false; reason: "not_found" }
  // Not "Falhou" any more (already retried, dispensed, another tab): nothing
  // changes, so a reload or a second click never queues it twice.
  | { ok: false; reason: "not_failed" }
  // The material has another reading open (index ai_jobs_one_open_per_material).
  | { ok: false; reason: "already_open" };

// "Tentar de novo" (docs/especificacao.md, section 7.3.2): a failed reading goes back
// to "Na fila" with the attempts and the error cleared, as if just asked,
// and the processor is woken. One immediate transaction, and only from
// "failed": the same job is reused, so the queue never gets a duplicate.
export function retryFailedReading(
  db: Db,
  userId: string,
  jobId: string,
  now: Date = new Date(),
  wake: () => void = wakeAiProcessor,
): RetryResult {
  const found = findUserReading(db, userId, jobId);
  if (!found) return { ok: false, reason: "not_found" };
  let changed: boolean;
  try {
    changed = db.transaction(
      (tx) =>
        tx
          .update(aiJobs)
          .set({
            status: "pending",
            attempts: 0,
            invalidResponses: 0,
            nextAttemptAt: null,
            errorKind: null,
            error: null,
            updatedAt: now,
          })
          .where(and(eq(aiJobs.id, found.job.id), eq(aiJobs.status, "failed")))
          .run().changes === 1,
      { behavior: "immediate" },
    );
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "already_open" };
    throw error;
  }
  if (!changed) return { ok: false, reason: "not_failed" };
  wake();
  const { id, termId, courseId } = found.material;
  return { ok: true, material: { id, termId, courseId } };
}

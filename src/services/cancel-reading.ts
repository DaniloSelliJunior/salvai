import { cancelAiJob, findUserReading } from "../db/ai-jobs";
import type { Db } from "../db/open";
import { cancelRunningReading } from "./ai-wake";

export type CancelResult =
  | { ok: true; material: { id: string; termId: string; courseId: string | null } }
  | { ok: false; reason: "not_found" }
  // Already read, failed or cancelled: nothing changes, the page shows it.
  | { ok: false; reason: "not_active" };

// "Cancelar leitura" (docs/especificacao.md, section 11.3): a reading in the queue or
// running becomes "discarded", and the file stays. The database comes first:
// from then on no answer can be saved for it (finishAiJob() only writes a
// "running" reading). Then the call on its way, if any, is let go, so the
// next reading does not wait for it.
export function cancelReading(
  db: Db,
  userId: string,
  jobId: string,
  now: Date = new Date(),
  abort: (jobId: string) => void = cancelRunningReading,
): CancelResult {
  const found = findUserReading(db, userId, jobId);
  if (!found) return { ok: false, reason: "not_found" };
  if (!cancelAiJob(db, found.job.id, now)) return { ok: false, reason: "not_active" };
  abort(found.job.id);
  const { id, termId, courseId } = found.material;
  return { ok: true, material: { id, termId, courseId } };
}

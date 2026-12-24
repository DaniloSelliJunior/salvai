import { findUserMaterial } from "../db/materials";
import type { Db } from "../db/open";
import { type AiJobFlow, aiJobs } from "../db/schema";
import { isUniqueViolation } from "../db/terms";
import { acceptAiPrivacy, hasAcceptedAiPrivacy } from "../db/users";
import { isReadableByAi } from "../domain/ai-reading";
import { wakeAiProcessor } from "./ai-wake";

export type ReadingRequest = {
  userId: string;
  materialId: string;
  flow: AiJobFlow;
  // The student accepted the privacy notice shown before the first reading.
  acceptPrivacy: boolean;
  configured: boolean; // aiConfigured(), in src/config.ts
};

export type ReadingRequestResult =
  | { ok: true; termId: string; jobId: string }
  | {
      ok: false;
      reason:
        | "not_found"
        | "not_configured"
        | "not_readable"
        | "privacy_required"
        // Another reading of the file is open (index ai_jobs_one_open_per_material).
        | "already_open";
    };

// "Ler plano" and "Ler horário" on a file that is already stored: the same
// checks as an upload with a reading (upload-material.ts). The reading and the
// acceptance of the notice are saved together or not at all.
export function requestReading(
  db: Db,
  { userId, materialId, flow, acceptPrivacy, configured }: ReadingRequest,
  now: Date = new Date(),
  wake: () => void = wakeAiProcessor,
): ReadingRequestResult {
  let result: ReadingRequestResult;
  try {
    result = db.transaction(
      (tx): ReadingRequestResult => {
        const material = findUserMaterial(tx, userId, materialId);
        if (!material) return { ok: false, reason: "not_found" };
        if (!configured) return { ok: false, reason: "not_configured" };
        if (!isReadableByAi(material)) return { ok: false, reason: "not_readable" };
        if (!hasAcceptedAiPrivacy(tx, userId)) {
          if (!acceptPrivacy) return { ok: false, reason: "privacy_required" };
          acceptAiPrivacy(tx, userId, now);
        }
        const job = tx.insert(aiJobs).values({ materialId, flow, createdAt: now, updatedAt: now }).returning().get();
        return { ok: true, termId: material.termId, jobId: job.id };
      },
      { behavior: "immediate" },
    );
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "already_open" };
    throw error;
  }
  if (result.ok) wake();
  return result;
}

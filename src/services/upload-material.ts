import { createHash, randomUUID } from "node:crypto";
import { AI_MAX_FILE_BYTES } from "../domain/ai-reading";
import { detectFileType } from "../domain/file-signature";
import {
  findDuplicate,
  findTermCourse,
  findUserTerm,
  insertMaterial,
  type AiJob,
  type Duplicate,
  type Material,
} from "../db/materials";
import type { Db } from "../db/open";
import type { AiJobFlow } from "../db/schema";
import { hasAcceptedAiPrivacy } from "../db/users";
import type { FileStorage } from "../storage/file-storage";

export type UploadInput = {
  userId: string;
  termId: string;
  courseId: string | null;
  fileName: string;
  bytes: Uint8Array;
  allowDuplicate: boolean;
  maxBytes: number;
  // "Ler horário" or "Ler plano" in the upload dialog; null just stores.
  aiFlow: AiJobFlow | null;
  // The student accepted the privacy notice shown before the first reading.
  acceptAiPrivacy: boolean;
};

export type UploadResult =
  | { ok: true; material: Material; aiJob: AiJob | null }
  | {
      ok: false;
      reason:
        | "term_not_found"
        | "course_not_found"
        | "empty"
        | "too_large"
        | "unsupported_type"
        // Asked to read a file above 14 MB (AGENTS.md, section 4).
        | "too_large_for_ai"
        // Asked to read before accepting the privacy notice: the screen
        // shows it and sends again with acceptAiPrivacy.
        | "ai_privacy_required";
    }
  | { ok: false; reason: "duplicate"; duplicate: Duplicate };

// Receives a file for a term (and optionally a course) and stores it.
// Knows nothing about HTTP: the route turns the result into a response.
// Database and storage come as parameters, so tests can use their own.
export async function uploadMaterial(
  deps: { db: Db; storage: FileStorage },
  input: UploadInput,
): Promise<UploadResult> {
  const { db, storage } = deps;

  if (!findUserTerm(db, input.userId, input.termId)) {
    return { ok: false, reason: "term_not_found" };
  }
  if (input.courseId && !findTermCourse(db, input.termId, input.courseId)) {
    return { ok: false, reason: "course_not_found" };
  }

  // File checks, in this order: size, signature, hash.
  if (input.bytes.byteLength === 0) return { ok: false, reason: "empty" };
  if (input.bytes.byteLength > input.maxBytes) {
    return { ok: false, reason: "too_large" };
  }
  const mimeType = detectFileType(input.bytes);
  if (!mimeType) return { ok: false, reason: "unsupported_type" };

  // Reading checks come before the duplicate question: the privacy notice
  // must be accepted before anything else is asked or saved.
  let acceptPrivacyFor: string | undefined;
  if (input.aiFlow) {
    if (input.bytes.byteLength > AI_MAX_FILE_BYTES) return { ok: false, reason: "too_large_for_ai" };
    if (!hasAcceptedAiPrivacy(db, input.userId)) {
      if (!input.acceptAiPrivacy) return { ok: false, reason: "ai_privacy_required" };
      acceptPrivacyFor = input.userId;
    }
  }

  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  if (!input.allowDuplicate) {
    const duplicate = findDuplicate(db, input.userId, sha256);
    if (duplicate) return { ok: false, reason: "duplicate", duplicate };
  }

  // File first, then the database row. If the row fails, remove the file, so
  // there is never a file without a row nor a row without a file.
  const id = randomUUID();
  await storage.save(id, input.bytes);
  try {
    const saved = insertMaterial(
      db,
      {
        id,
        termId: input.termId,
        courseId: input.courseId,
        originalName: cleanOriginalName(input.fileName),
        mimeType,
        sizeBytes: input.bytes.byteLength,
        sha256,
      },
      input.aiFlow ? { flow: input.aiFlow, acceptPrivacyFor, now: new Date() } : undefined,
    );
    return { ok: true, ...saved };
  } catch (error) {
    await storage.delete(id);
    throw error;
  }
}

// The original name is only shown on screen, never used as a path. Still,
// keep it printable and bounded.
export function cleanOriginalName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return Array.from(cleaned).slice(0, 255).join("") || "arquivo";
}

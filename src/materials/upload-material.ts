import { createHash, randomUUID } from "node:crypto";
import { detectFileType } from "../domain/file-signature";
import {
  findDuplicate,
  findTermCourse,
  findUserTerm,
  insertMaterial,
  type Duplicate,
  type Material,
} from "../db/materials";
import type { Db } from "../db/open";
import type { FileStorage } from "../storage/file-storage";

export type UploadInput = {
  userId: string;
  termId: string;
  courseId: string | null;
  fileName: string;
  bytes: Uint8Array;
  allowDuplicate: boolean;
  maxBytes: number;
};

export type UploadResult =
  | { ok: true; material: Material }
  | {
      ok: false;
      reason:
        | "term_not_found"
        | "course_not_found"
        | "empty"
        | "too_large"
        | "unsupported_type";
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
    const material = insertMaterial(db, {
      id,
      termId: input.termId,
      courseId: input.courseId,
      originalName: cleanOriginalName(input.fileName),
      mimeType,
      sizeBytes: input.bytes.byteLength,
      sha256,
      // Manual upload, no AI: goes straight to confirmed (state diagram).
      reviewStatus: "confirmed",
    });
    return { ok: true, material };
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

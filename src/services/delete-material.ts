import { deleteMaterialRow } from "../db/material-edits";
import type { Db } from "../db/open";
import type { FileStorage } from "../storage/file-storage";

export type DeleteMaterialResult =
  // `fileLeft`: the database is done, but the disk refused to delete the file.
  | { ok: true; fileLeft: boolean }
  | { ok: false; reason: "not_found" | "being_read" };

// The database first: if it refuses, the file is still there, untouched. The
// other order could leave a file on the screen with nothing behind it. The
// file on disk is named after the material's ID, so no other material ever
// uses it (a repeated upload has its own copy).
export async function deleteMaterial(
  { db, storage, log = console.error }: { db: Db; storage: FileStorage; log?: (message: string) => void },
  userId: string,
  materialId: string,
): Promise<DeleteMaterialResult> {
  const result = deleteMaterialRow(db, userId, materialId);
  if (!result.ok) return result;
  try {
    await storage.delete(materialId);
    return { ok: true, fileLeft: false };
  } catch (error) {
    log(`O arquivo ${materialId} saiu do banco, mas não do disco (${(error as NodeJS.ErrnoException)?.code ?? "erro"}).`);
    return { ok: true, fileLeft: true };
  }
}

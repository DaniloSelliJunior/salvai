import path from "node:path";
import type { FileStorage } from "./file-storage";
import { LocalFileStorage } from "./local-file-storage";

export {
  FileNotFoundError,
  HardLinksNotSupportedError,
  type FileStorage,
} from "./file-storage";

// Same reason as the database client: survive dev-server reloads, and clean
// stale temporary files once per process instead of on every request.
const globalForStorage = globalThis as unknown as {
  salvaiStorage?: Promise<FileStorage>;
};

// The storage the app uses: <DATA_DIR>/files.
export function getFileStorage(): Promise<FileStorage> {
  if (!globalForStorage.salvaiStorage) {
    const dataDir = process.env.DATA_DIR ?? "./data";
    globalForStorage.salvaiStorage = LocalFileStorage.open(
      path.resolve(dataDir, "files"),
    ).catch((error) => {
      // Do not cache a failure: the next call tries again.
      globalForStorage.salvaiStorage = undefined;
      throw error;
    });
  }
  return globalForStorage.salvaiStorage;
}

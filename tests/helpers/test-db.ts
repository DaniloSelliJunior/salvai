import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { MIGRATIONS_FOLDER, openDatabase } from "../../src/db/open";

// A fresh, migrated database in its own temporary folder.
export function createTestDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "salvai-test-"));
  const file = path.join(dir, "salvai.db");
  const db = openDatabase(file);
  migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return {
    db,
    dir,
    file,
    cleanup() {
      db.$client.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

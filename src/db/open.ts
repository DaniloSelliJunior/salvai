import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { readMigrationFiles } from "drizzle-orm/migrator";
import * as schema from "./schema";

export const MIGRATIONS_FOLDER = path.join(process.cwd(), "src/db/migrations");

export function databaseFile(dataDir = process.env.DATA_DIR ?? "./data") {
  return path.resolve(dataDir, "salvai.db");
}

// Opens the SQLite file and returns the Drizzle client. Knows nothing about
// Next.js, so tests and scripts can use it too.
export function openDatabase(file: string) {
  if (file !== ":memory:") {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  }
  const sqlite = new Database(file);
  // Lets reads happen while a write is in progress.
  sqlite.pragma("journal_mode = WAL");
  // SQLite ships with foreign keys off; it must be set on every connection.
  sqlite.pragma("foreign_keys = ON");
  return drizzle({ client: sqlite, schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof openDatabase>;

// Migrations run by command (npm run db:migrate), never on startup. This turns
// a forgotten migration into a clear message instead of "no such table".
export function assertMigrated(db: Db, migrationsFolder = MIGRATIONS_FOLDER) {
  const expected = readMigrationFiles({ migrationsFolder }).length;
  const hasTable = db.$client
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
    )
    .get();
  const applied = hasTable
    ? (
        db.$client
          .prepare("SELECT COUNT(*) AS count FROM __drizzle_migrations")
          .get() as { count: number }
      ).count
    : 0;
  if (applied < expected) {
    throw new Error(
      `O banco tem ${applied} de ${expected} migrações. Rode: npm run db:migrate`,
    );
  }
}

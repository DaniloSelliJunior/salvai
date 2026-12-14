import { connection } from "next/server";
import { assertMigrated, databaseFile, openDatabase, type Db } from "./open";

// The dev server reloads modules on every change. Keeping the client on
// globalThis reuses one connection instead of opening a new one each time.
const globalForDb = globalThis as unknown as { salvaiDb?: Db };

// The one shared connection, opened on first use. Throws a clear message
// when a migration is missing.
export function sharedDb(): Db {
  if (!globalForDb.salvaiDb) {
    const db = openDatabase(databaseFile());
    assertMigrated(db);
    globalForDb.salvaiDb = db;
  }
  return globalForDb.salvaiDb;
}

// The only way pages, actions and routes reach the database.
//
// better-sqlite3 is synchronous, so Next.js cannot tell that a page reads
// data and could prerender it at build time, freezing the data of that
// moment. `connection()` marks the caller as request-time (ƒ in the build).
// Code outside a request (the AI processor) uses sharedDb() directly.
export async function getDb(): Promise<Db> {
  await connection();
  return sharedDb();
}

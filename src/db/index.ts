import { headers } from "next/headers";
import { connection } from "next/server";
import { isLocalHost } from "../http/same-origin";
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
//
// Also the one place where pages and Server Functions refuse a foreign Host
// (DNS rebinding), with the check of the file routes: without the database
// there is nothing to show or change.
export async function getDb(): Promise<Db> {
  await connection();
  if (!isLocalHost({ headers: await headers() }))
    throw new Error("Pedido recusado: o endereço (Host) não é o deste computador. Abra http://127.0.0.1:3000 ou http://localhost:3000.");
  return sharedDb();
}

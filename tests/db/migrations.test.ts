import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { afterEach, expect, it } from "vitest";
import { assertMigrated, MIGRATIONS_FOLDER, openDatabase } from "../../src/db/open";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "salvai-migrations-"));
  dirs.push(dir);
  return dir;
}

// A copy of the migrations folder holding only the first `count` migrations,
// to build a database as it was at an earlier stage.
function migrationsUpTo(count: number) {
  const dir = tempDir();
  const journal = JSON.parse(fs.readFileSync(path.join(MIGRATIONS_FOLDER, "meta/_journal.json"), "utf8"));
  journal.entries = journal.entries.slice(0, count);
  fs.mkdirSync(path.join(dir, "meta"));
  fs.writeFileSync(path.join(dir, "meta/_journal.json"), JSON.stringify(journal));
  for (const entry of journal.entries) {
    fs.copyFileSync(path.join(MIGRATIONS_FOLDER, `${entry.tag}.sql`), path.join(dir, `${entry.tag}.sql`));
  }
  return dir;
}

it("upgrades a stage 1 database keeping its materials", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(1) });
    const sqlite = db.$client;
    sqlite.prepare("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)").run();
    sqlite
      .prepare("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)")
      .run();
    sqlite
      .prepare(
        "INSERT INTO materials (id, term_id, original_name, mime_type, size_bytes, sha256, uploaded_at, review_status) VALUES ('m', 't', 'horario.png', 'image/png', 10, 'abc', 0, 'confirmed')",
      )
      .run();

    expect(() => assertMigrated(db)).toThrow(/npm run db:migrate/);
    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    assertMigrated(db);

    expect(sqlite.prepare("SELECT id, original_name FROM materials").all()).toEqual([
      { id: "m", original_name: "horario.png" },
    ]);
    const columns = (sqlite.prepare("PRAGMA table_info(materials)").all() as { name: string }[]).map((c) => c.name);
    expect(columns).not.toContain("review_status");
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
  } finally {
    db.$client.close();
  }
});

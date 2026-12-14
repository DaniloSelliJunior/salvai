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

it("adds the term to slots and assessments, keeping lessons and their ids", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(2) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    run("INSERT INTO courses (id, term_id, name, name_key, created_at) VALUES ('c', 't', 'Cálculo', 'calculo', 0)");
    run("INSERT INTO materials (id, term_id, original_name, mime_type, size_bytes, sha256, uploaded_at) VALUES ('m', 't', 'horario.png', 'image/png', 10, 'abc', 0)");
    run("INSERT INTO schedule_slots (id, course_id, weekday, start_time, end_time, source_material_id, created_at) VALUES ('s', 'c', 1, '08:00', '10:00', 'm', 0)");
    run("INSERT INTO lessons (id, course_id, slot_id, date, created_at) VALUES ('l', 'c', 's', '2026-08-03', 0)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, created_at) VALUES ('e', 't', 'c', 'exam', 'P1', '2026-10-02', 0)");
    run("INSERT INTO assessments (id, course_id, name, name_key, weight, event_id, created_at) VALUES ('a', 'c', 'P1', 'p1', 0.3, 'e', 0)");

    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    assertMigrated(db);

    expect(sqlite.prepare("SELECT id, term_id, source_material_id FROM schedule_slots").all()).toEqual([
      { id: "s", term_id: "t", source_material_id: "m" },
    ]);
    expect(sqlite.prepare("SELECT id, term_id, event_id FROM assessments").all()).toEqual([
      { id: "a", term_id: "t", event_id: "e" },
    ]);
    expect(sqlite.prepare("SELECT id, slot_id, date FROM lessons").all()).toEqual([
      { id: "l", slot_id: "s", date: "2026-08-03" },
    ]);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    // No leftovers of the rebuild, and the CHECKs point at the renamed table.
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE instr(sql, '__new_') > 0 OR name IN ('__lessons_copy', '__new_assessments', '__new_schedule_slots')").all()).toEqual([]);
    expect(() => run("UPDATE schedule_slots SET weekday = 9")).toThrow(/schedule_slots_weekday_iso/);
    // The lessons still protect their slot.
    expect(() => run("DELETE FROM schedule_slots")).toThrow(/FOREIGN KEY constraint failed/);
  } finally {
    db.$client.close();
  }
});

it("stores the kind in assessments, taken from the event, and 'exam' when there is no date", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(3) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    run("INSERT INTO courses (id, term_id, name, name_key, created_at) VALUES ('c', 't', 'Cálculo', 'calculo', 0)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, created_at) VALUES ('e1', 't', 'c', 'exam', 'P1', '2026-10-02', 0)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, created_at) VALUES ('e2', 't', 'c', 'assignment', 'T1', '2026-10-09', 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, weight, event_id, created_at) VALUES ('a1', 't', 'c', 'P1', 'p1', 0.3, 'e1', 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, weight, event_id, created_at) VALUES ('a2', 't', 'c', 'T1', 't1', 0.2, 'e2', 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, created_at) VALUES ('a3', 't', 'c', 'Trabalho final', 'trabalho final', 0)");

    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    assertMigrated(db);

    expect(sqlite.prepare("SELECT id, kind, event_id, weight FROM assessments ORDER BY id").all()).toEqual([
      { id: "a1", kind: "exam", event_id: "e1", weight: 0.3 },
      { id: "a2", kind: "assignment", event_id: "e2", weight: 0.2 },
      { id: "a3", kind: "exam", event_id: null, weight: null },
    ]);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE instr(sql, '__new_') > 0 OR name IN ('__new_assessments', 'events_id_course_id_unique')").all()).toEqual([]);
    expect(() => run("UPDATE assessments SET kind = 'holiday' WHERE id = 'a3'")).toThrow(/assessments_kind_known/);
    // The event kind must match the assessment kind.
    expect(() => run("UPDATE assessments SET kind = 'assignment' WHERE id = 'a1'")).toThrow(/FOREIGN KEY constraint failed/);
  } finally {
    db.$client.close();
  }
});

it("adds the error kind to AI jobs and the processor lock table, keeping the jobs", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(4) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    for (const id of ["m1", "m2", "m3"]) {
      run(`INSERT INTO materials (id, term_id, original_name, mime_type, size_bytes, sha256, uploaded_at) VALUES ('${id}', 't', '${id}.pdf', 'application/pdf', 10, '${id}', 0)`);
    }
    run("INSERT INTO ai_jobs (id, material_id, flow, status, attempts, next_attempt_at, created_at, updated_at) VALUES ('j1', 'm1', 'schedule', 'pending', 2, 5000, 0, 0)");
    run(`INSERT INTO ai_jobs (id, material_id, flow, status, draft, created_at, updated_at) VALUES ('j2', 'm2', 'syllabus', 'awaiting_review', '{"schemaVersion":1}', 0, 0)`);
    run(`INSERT INTO ai_jobs (id, material_id, flow, status, error, created_at, updated_at) VALUES ('j3', 'm3', 'syllabus', 'failed', '${"x".repeat(400)}', 0, 0)`);

    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    assertMigrated(db);

    expect(
      sqlite.prepare("SELECT id, status, attempts, next_attempt_at, draft, error_kind, length(error) AS error_length FROM ai_jobs ORDER BY id").all(),
    ).toEqual([
      { id: "j1", status: "pending", attempts: 2, next_attempt_at: 5000, draft: null, error_kind: null, error_length: null },
      { id: "j2", status: "awaiting_review", attempts: 0, next_attempt_at: null, draft: '{"schemaVersion":1}', error_kind: null, error_length: null },
      { id: "j3", status: "failed", attempts: 0, next_attempt_at: null, draft: null, error_kind: "permanent", error_length: 300 },
    ]);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare("SELECT name FROM sqlite_master WHERE instr(sql, '__new_') > 0 OR name = '__new_ai_jobs'").all()).toEqual([]);

    // The old rules still hold, and the new ones are in place.
    expect(() => run("INSERT INTO ai_jobs (id, material_id, flow, created_at, updated_at) VALUES ('j4', 'm1', 'schedule', 0, 0)")).toThrow(/UNIQUE constraint failed/);
    expect(() => run("UPDATE ai_jobs SET error_kind = 'timeout', error = 'x' WHERE id = 'j1'")).toThrow(/ai_jobs_error_kind_known/);
    expect(() => run("UPDATE ai_jobs SET error_kind = 'network' WHERE id = 'j1'")).toThrow(/ai_jobs_error_short/);
    expect(() => run(`UPDATE ai_jobs SET error_kind = 'network', error = '${"x".repeat(301)}' WHERE id = 'j1'`)).toThrow(/ai_jobs_error_short/);
    expect(() => run("DELETE FROM materials WHERE id = 'm1'")).toThrow(/FOREIGN KEY constraint failed/);

    run("INSERT INTO processor_locks (name, owner_id, acquired_at, expires_at) VALUES ('ai_jobs', 'a', 1000, 61000)");
    expect(() => run("INSERT INTO processor_locks (name, owner_id, acquired_at, expires_at) VALUES ('ai_jobs', 'b', 1000, 61000)")).toThrow(/UNIQUE constraint failed/);
    expect(() => run("UPDATE processor_locks SET expires_at = 1000")).toThrow(/processor_locks_expires_after_acquired/);
  } finally {
    db.$client.close();
  }
});

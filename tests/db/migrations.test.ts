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

it("adds the stage 3 columns to a stage 2 database without touching a single row", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(6) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, ai_privacy_accepted_at, created_at) VALUES ('u', 'Estudante', 7, 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    run("INSERT INTO courses (id, term_id, name, name_key, professor, created_at) VALUES ('c1', 't', 'Cálculo', 'calculo', 'Fulano', 1), ('c2', 't', 'Física', 'fisica', NULL, 2)");
    run("INSERT INTO materials (id, term_id, course_id, original_name, mime_type, size_bytes, sha256, uploaded_at) VALUES ('m1', 't', NULL, 'horario.png', 'image/png', 10, 'abc', 0), ('m2', 't', 'c1', 'plano.pdf', 'application/pdf', 20, 'def', 0)");
    run("INSERT INTO schedule_slots (id, term_id, course_id, weekday, start_time, end_time, location, valid_until, source_material_id, created_at) VALUES ('s1', 't', 'c1', 1, '08:00', '10:00', 'sala 12', '2026-10-01', 'm1', 0), ('s2', 't', 'c2', 2, '14:00', '17:20', NULL, NULL, 'm1', 0)");
    run("INSERT INTO lessons (id, course_id, slot_id, date, created_at) VALUES ('l1', 'c1', 's1', '2026-08-03', 0), ('l2', 'c1', 's1', '2026-08-10', 0), ('l3', 'c2', 's2', '2026-08-04', 0)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, source_material_id, source_page, created_at) VALUES ('e1', 't', 'c1', 'exam', 'P1', '2026-10-02', 'm2', 2, 0), ('e2', 't', NULL, 'holiday', 'Independência', '2026-09-07', NULL, NULL, 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, kind, weight, event_id, source_material_id, source_page, created_at) VALUES ('a1', 't', 'c1', 'P1', 'p1', 'exam', 0.3, 'e1', 'm2', 2, 0), ('a2', 't', 'c1', 'T1', 't1', 'assignment', NULL, NULL, NULL, NULL, 0)");
    run(`INSERT INTO ai_jobs (id, material_id, flow, status, draft, created_at, updated_at) VALUES ('j1', 'm2', 'syllabus', 'awaiting_review', '{"schemaVersion":1}', 0, 0)`);

    const tables = ["users", "terms", "courses", "materials", "schedule_slots", "lessons", "events", "assessments", "ai_jobs"];
    const rows = (table: string) => sqlite.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Record<string, unknown>[];
    const before = Object.fromEntries(tables.map((table) => [table, rows(table)]));

    migrate(db, { migrationsFolder: migrationsUpTo(7) });

    // Every old row, with every old value, plus the new columns: empty, and
    // "not missed" for the assessments.
    const added: Record<string, Record<string, unknown>> = {
      courses: { workload_hours: null, minimum_attendance: null, grading_rule: null },
      assessments: { grade: null, max_grade: null, parent_component_id: null, missed: 0 },
      lessons: { attendance: null, absence_hours: null },
    };
    for (const table of tables) {
      expect(rows(table)).toEqual(before[table].map((row) => ({ ...row, ...added[table] })));
    }
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare("PRAGMA integrity_check").all()).toEqual([{ integrity_check: "ok" }]);

    // The new rules are in place, by name, and the old keys still protect.
    const refused: [string, RegExp][] = [
      ["UPDATE courses SET workload_hours = 0", /courses_workload_positive/],
      ["UPDATE courses SET minimum_attendance = 75", /courses_minimum_attendance_range/],
      ["UPDATE courses SET grading_rule = '{'", /courses_grading_rule_json/],
      ["UPDATE assessments SET grade = -1", /assessments_grade_range/],
      ["UPDATE assessments SET max_grade = 0", /assessments_max_grade_positive/],
      ["UPDATE assessments SET parent_component_id = ''", /assessments_parent_component_filled/],
      ["UPDATE assessments SET missed = 2", /assessments_missed_boolean/],
      ["UPDATE lessons SET attendance = 'late'", /lessons_attendance_known/],
      ["UPDATE lessons SET absence_hours = -1", /lessons_absence_hours_range/],
      ["DELETE FROM courses", /FOREIGN KEY constraint failed/],
    ];
    for (const [sql, error] of refused) expect(() => run(sql)).toThrow(error);
    run("UPDATE lessons SET attendance = 'partial', absence_hours = 2 WHERE id = 'l1'");
    run("UPDATE courses SET workload_hours = 60, minimum_attendance = 0.75, grading_rule = '{}' WHERE id = 'c1'");
  } finally {
    db.$client.close();
  }
});

it("adds role, rule key and corrected hours to a database with grades and attendance", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(7) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    run(`INSERT INTO courses (id, term_id, name, name_key, workload_hours, minimum_attendance, grading_rule, created_at) VALUES ('c1', 't', 'ES1', 'es1', 60, 0.75, '{"version":1}', 1), ('c2', 't', 'Física', 'fisica', NULL, NULL, NULL, 2)`);
    run("INSERT INTO schedule_slots (id, term_id, course_id, weekday, start_time, end_time, created_at) VALUES ('s1', 't', 'c1', 1, '08:00', '12:00', 0)");
    run("INSERT INTO lessons (id, course_id, slot_id, date, attendance, absence_hours, created_at) VALUES ('l1', 'c1', 's1', '2026-08-03', 'partial', 2, 0), ('l2', 'c1', 's1', '2026-08-10', 'absent', NULL, 0), ('l3', 'c1', 's1', '2026-08-17', NULL, NULL, 0)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, created_at) VALUES ('e1', 't', 'c1', 'exam', 'P1', '2026-10-02', 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, kind, weight, event_id, grade, max_grade, parent_component_id, missed, created_at) VALUES ('a1', 't', 'c1', 'P1', 'p1', 'exam', 0.3, 'e1', 7.5, 10, NULL, 0, 0), ('a2', 't', 'c1', 'P2', 'p2', 'exam', 0.3, NULL, NULL, NULL, NULL, 1, 0), ('a3', 't', 'c1', 'Sprint 1', 'sprint 1', 'assignment', 0.4, NULL, 9, NULL, 'project', 0, 0), ('a4', 't', 'c2', 'P1', 'p1', 'exam', NULL, NULL, NULL, NULL, NULL, 0, 0)");

    const tables = ["users", "terms", "courses", "schedule_slots", "lessons", "events", "assessments"];
    const rows = (table: string) => sqlite.prepare(`SELECT * FROM ${table} ORDER BY id`).all() as Record<string, unknown>[];
    const before = Object.fromEntries(tables.map((table) => [table, rows(table)]));

    migrate(db, { migrationsFolder: migrationsUpTo(8) });

    const added: Record<string, Record<string, unknown>> = {
      assessments: { role: "regular", rule_key: null },
      lessons: { hours_override: null },
    };
    for (const table of tables) {
      expect(rows(table)).toEqual(before[table].map((row) => ({ ...row, ...added[table] })));
    }
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare("PRAGMA integrity_check").all()).toEqual([{ integrity_check: "ok" }]);

    expect(() => run("UPDATE assessments SET role = 'extra'")).toThrow(/assessments_role_known/);
    expect(() => run("UPDATE assessments SET rule_key = ''")).toThrow(/assessments_rule_key_filled/);
    expect(() => run("UPDATE lessons SET hours_override = 0")).toThrow(/lessons_hours_override_positive/);
    run("UPDATE lessons SET hours_override = 3 WHERE id = 'l1'");

    // The same key in another course is fine; twice in one course is not.
    run("UPDATE assessments SET rule_key = 'P1' WHERE id IN ('a1', 'a4')");
    expect(() => run("UPDATE assessments SET rule_key = 'P1' WHERE id = 'a2'")).toThrow(/UNIQUE constraint failed/);
    run("UPDATE assessments SET role = 'substitute' WHERE id = 'a2'");
    // Renaming keeps the link.
    run("UPDATE assessments SET name = 'Prova 1', name_key = 'prova 1' WHERE id = 'a1'");
    expect(sqlite.prepare("SELECT rule_key FROM assessments WHERE id = 'a1'").get()).toEqual({ rule_key: "P1" });
  } finally {
    db.$client.close();
  }
});

it("removes the parent component, keeping every other value of the assessments", () => {
  const db = openDatabase(path.join(tempDir(), "salvai.db"));
  try {
    migrate(db, { migrationsFolder: migrationsUpTo(8) });
    const sqlite = db.$client;
    const run = (sql: string) => sqlite.prepare(sql).run();
    run("INSERT INTO users (id, name, created_at) VALUES ('u', 'Estudante', 0)");
    run("INSERT INTO terms (id, user_id, name, name_key, start_date, end_date, created_at) VALUES ('t', 'u', '2026/2', '2026/2', '2026-08-03', '2026-12-19', 0)");
    run("INSERT INTO courses (id, term_id, name, name_key, created_at) VALUES ('c1', 't', 'ES1', 'es1', 1)");
    run("INSERT INTO events (id, term_id, course_id, kind, title, date, created_at) VALUES ('e1', 't', 'c1', 'exam', 'P1', '2026-10-02', 0)");
    run("INSERT INTO assessments (id, term_id, course_id, name, name_key, kind, weight, event_id, grade, max_grade, parent_component_id, missed, role, rule_key, created_at) VALUES ('a1', 't', 'c1', 'P1', 'p1', 'exam', 0.3, 'e1', 7.5, 10, NULL, 0, 'regular', 'P1', 0), ('a2', 't', 'c1', 'Sprint 1', 'sprint 1', 'assignment', 0.4, NULL, 9, NULL, 'project', 0, 'regular', 'S1', 0), ('a3', 't', 'c1', 'Sub', 'sub', 'exam', NULL, NULL, NULL, NULL, NULL, 1, 'substitute', NULL, 0)");
    const rows = () => sqlite.prepare("SELECT * FROM assessments ORDER BY id").all() as Record<string, unknown>[];
    const before = rows();

    migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
    assertMigrated(db);

    for (const row of before) delete row.parent_component_id;
    expect(rows()).toEqual(before);
    expect(sqlite.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(sqlite.prepare("PRAGMA integrity_check").all()).toEqual([{ integrity_check: "ok" }]);
    // The other rules survived.
    expect(() => run("UPDATE assessments SET grade = -1")).toThrow(/assessments_grade_range/);
    expect(() => run("UPDATE assessments SET rule_key = 'P1' WHERE id = 'a2'")).toThrow(/UNIQUE constraint failed/);
    expect(() => run("DELETE FROM events")).toThrow(/FOREIGN KEY constraint failed/);
  } finally {
    db.$client.close();
  }
});

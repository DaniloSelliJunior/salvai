import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  foreignKey,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { assessmentKinds } from "../domain/schemas";

// Conventions (AGENTS.md, section 4):
// - IDs are UUID text, generated in code.
// - Calendar dates (no time) are "YYYY-MM-DD" text.
// - Instants are integers with milliseconds since the epoch (UTC).
// - Column names become snake_case through the `casing` option.
// - Names that must be unique also store `nameKey` (see domain/name-key.ts),
//   so "Cálculo " and "calculo" count as the same name.

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
  integer({ mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

// CHECK constraints cannot take query parameters, so the allowed values are
// written into the SQL. They are constants from this file, never user input.
const oneOf = (column: AnySQLiteColumn, values: readonly string[]) =>
  sql`${column} IN (${sql.raw(values.map((value) => `'${value}'`).join(", "))})`;

// "YYYY-MM-DD" shape only; whether the day exists is checked in code
// (domain/calendar-date.ts and the Zod schemas).
const isIsoDate = (column: AnySQLiteColumn) =>
  sql`${column} GLOB '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]'`;

// "HH:MM", 00:00 to 23:59.
const isTime = (column: AnySQLiteColumn) =>
  sql`(${column} GLOB '[0-1][0-9]:[0-5][0-9]' OR ${column} GLOB '2[0-3]:[0-5][0-9]')`;

export const users = sqliteTable("users", {
  id: id(),
  name: text().notNull(),
  // Optional until login exists (stage 10).
  email: text(),
  // When the user accepted the privacy notice of the free AI tier (AGENTS.md,
  // section 4). Empty until the first reading; asked once per user.
  aiPrivacyAcceptedAt: integer({ mode: "timestamp_ms" }),
  createdAt: createdAt(),
});

export const terms = sqliteTable(
  "terms",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    name: text().notNull(),
    nameKey: text().notNull(),
    startDate: text().notNull(),
    endDate: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("terms_user_id_name_key_unique").on(t.userId, t.nameKey),
    // "YYYY-MM-DD" text sorts the same way as the dates it represents.
    check("terms_end_after_start", sql`${t.endDate} > ${t.startDate}`),
  ],
);

export const courses = sqliteTable(
  "courses",
  {
    id: id(),
    termId: text()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    name: text().notNull(),
    nameKey: text().notNull(),
    professor: text(),
    createdAt: createdAt(),
    // Stage 3 (AGENTS.md, section 9). All empty until the student fills them
    // in or a plan is confirmed. Workload in clock hours; minimum attendance
    // as a fraction (0.75 = 75%).
    workloadHours: integer(),
    minimumAttendance: real(),
    // The grading rule as JSON. The database only checks that it is JSON; its
    // shape is checked by Zod in the code.
    gradingRule: text({ mode: "json" }),
  },
  (t) => [
    uniqueIndex("courses_term_id_name_key_unique").on(t.termId, t.nameKey),
    // Target of the composite foreign key in materials. `id` alone is already
    // unique; the pair exists so SQLite can check "course of this term".
    uniqueIndex("courses_id_term_id_unique").on(t.id, t.termId),
    check("courses_workload_positive", sql`${t.workloadHours} IS NULL OR ${t.workloadHours} > 0`),
    check(
      "courses_minimum_attendance_range",
      sql`${t.minimumAttendance} IS NULL OR ${t.minimumAttendance} BETWEEN 0 AND 1`,
    ),
    check("courses_grading_rule_json", sql`${t.gradingRule} IS NULL OR json_valid(${t.gradingRule})`),
  ],
);

// A material only records the file. What the AI read from it, and the state
// of that reading, lives in ai_jobs (AGENTS.md, section 8).
export const materials = sqliteTable(
  "materials",
  {
    id: id(),
    termId: text()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    // Empty for term-wide files such as the class schedule. When set, the
    // composite foreign key below guarantees the course is in this term.
    courseId: text(),
    // Shown to the user only; the file on disk is named after `id`.
    originalName: text().notNull(),
    mimeType: text().notNull(),
    sizeBytes: integer().notNull(),
    sha256: text().notNull(),
    uploadedAt: integer({ mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    // A NULL course_id skips this check (SQLite "MATCH SIMPLE"), which is what
    // term-wide files need.
    foreignKey({
      name: "materials_course_in_term_fk",
      columns: [t.courseId, t.termId],
      foreignColumns: [courses.id, courses.termId],
    }).onDelete("restrict"),
    index("materials_term_id_idx").on(t.termId),
    index("materials_course_id_idx").on(t.courseId),
    index("materials_sha256_idx").on(t.sha256),
    // Target of the composite foreign keys "source file of this term" (events,
    // schedule_slots, assessments).
    uniqueIndex("materials_id_term_id_unique").on(t.id, t.termId),
  ],
);

// One weekly class of a course (AGENTS.md, section 8). A schedule change from
// a date is two rows: the old one valid until the day before, the new one
// valid from the date. Overlapping slots of the same course are refused by the
// form validation, not here: generateLessons() does not fix duplicates.
export const scheduleSlots = sqliteTable(
  "schedule_slots",
  {
    id: id(),
    // Repeats the course's term so the composite foreign keys below can check
    // that the course and the source file belong to the same term.
    termId: text()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    courseId: text().notNull(),
    weekday: integer().notNull(), // ISO 8601: 1 = Monday ... 7 = Sunday
    startTime: text().notNull(), // "HH:MM"
    endTime: text().notNull(),
    location: text(),
    validFrom: text(), // empty = from the term start
    validUntil: text(), // empty = until the term end
    // The schedule print it was read from, if any (principle 2).
    sourceMaterialId: text(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "schedule_slots_course_in_term_fk",
      columns: [t.courseId, t.termId],
      foreignColumns: [courses.id, courses.termId],
    }).onDelete("restrict"),
    foreignKey({
      name: "schedule_slots_source_in_term_fk",
      columns: [t.sourceMaterialId, t.termId],
      foreignColumns: [materials.id, materials.termId],
    }).onDelete("restrict"),
    index("schedule_slots_course_id_idx").on(t.courseId),
    // Target of the composite foreign key in lessons.
    uniqueIndex("schedule_slots_id_course_id_unique").on(t.id, t.courseId),
    check("schedule_slots_weekday_iso", sql`${t.weekday} BETWEEN 1 AND 7`),
    check("schedule_slots_times_format", sql`${isTime(t.startTime)} AND ${isTime(t.endTime)}`),
    check("schedule_slots_end_after_start", sql`${t.endTime} > ${t.startTime}`),
    check(
      "schedule_slots_valid_dates_format",
      sql`(${t.validFrom} IS NULL OR ${isIsoDate(t.validFrom)}) AND (${t.validUntil} IS NULL OR ${isIsoDate(t.validUntil)})`,
    ),
    check(
      "schedule_slots_valid_until_after_from",
      sql`${t.validFrom} IS NULL OR ${t.validUntil} IS NULL OR ${t.validUntil} >= ${t.validFrom}`,
    ),
  ],
);

// What the student marked for a lesson (AGENTS.md, section 9, "Presença").
// Empty = not marked yet. "no_class": the class did not happen.
export const attendanceMarks = ["attended", "absent", "partial", "no_class"] as const;

// A class on a given day, generated from a slot by generateLessons() and kept
// in sync by syncTermLessons() (db/lessons.ts). The pair (slot, date)
// identifies it, so recalculating keeps the ids of lessons that did not change.
// Time and place come from the slot. Title and summary arrive in stage 4.
export const lessons = sqliteTable(
  "lessons",
  {
    id: id(),
    courseId: text().notNull(),
    slotId: text().notNull(),
    date: text().notNull(),
    createdAt: createdAt(),
    attendance: text({ enum: attendanceMarks }),
    // Hours missed, typed by the student when the mark is "partial".
    absenceHours: integer(),
    // Length of this lesson corrected by the student, in whole clock hours.
    // Empty = the length of the slot (lessonHours() in domain/attendance.ts).
    hoursOverride: integer(),
  },
  (t) => [
    // The slot belongs to the same course as the lesson.
    foreignKey({
      name: "lessons_slot_in_course_fk",
      columns: [t.slotId, t.courseId],
      foreignColumns: [scheduleSlots.id, scheduleSlots.courseId],
    }).onDelete("restrict"),
    uniqueIndex("lessons_slot_id_date_unique").on(t.slotId, t.date),
    index("lessons_course_id_date_idx").on(t.courseId, t.date),
    check("lessons_date_format", isIsoDate(t.date)),
    check("lessons_attendance_known", sql`${t.attendance} IS NULL OR ${oneOf(t.attendance, attendanceMarks)}`),
    check("lessons_absence_hours_range", sql`${t.absenceHours} IS NULL OR ${t.absenceHours} >= 0`),
    check("lessons_hours_override_positive", sql`${t.hoursOverride} IS NULL OR ${t.hoursOverride} > 0`),
  ],
);

export const eventKinds = ["exam", "assignment", "holiday", "other"] as const;
export type EventKind = (typeof eventKinds)[number];

// Something on a date: exam, assignment, holiday or other. Holidays belong to
// the whole term (no course); exams and assignments always have a course.
export const events = sqliteTable(
  "events",
  {
    id: id(),
    termId: text()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    courseId: text(),
    kind: text({ enum: eventKinds }).notNull(),
    title: text().notNull(),
    date: text().notNull(),
    // File and page it was read from (principle 2). The page is only a
    // reference until text extraction exists (stage 4 or 6).
    sourceMaterialId: text(),
    sourcePage: integer(),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "events_course_in_term_fk",
      columns: [t.courseId, t.termId],
      foreignColumns: [courses.id, courses.termId],
    }).onDelete("restrict"),
    foreignKey({
      name: "events_source_in_term_fk",
      columns: [t.sourceMaterialId, t.termId],
      foreignColumns: [materials.id, materials.termId],
    }).onDelete("restrict"),
    // Target of the composite foreign key in assessments: same course and
    // same kind (an exam assessment points to an exam event).
    uniqueIndex("events_id_course_id_kind_unique").on(t.id, t.courseId, t.kind),
    index("events_term_id_date_idx").on(t.termId, t.date),
    check("events_kind_known", oneOf(t.kind, eventKinds)),
    check("events_date_format", isIsoDate(t.date)),
    check(
      "events_course_by_kind",
      sql`(${t.kind} = 'holiday' AND ${t.courseId} IS NULL) OR (${t.kind} IN ('exam', 'assignment') AND ${t.courseId} IS NOT NULL) OR ${t.kind} = 'other'`,
    ),
    check(
      "events_source_page",
      sql`${t.sourcePage} IS NULL OR (${t.sourcePage} >= 1 AND ${t.sourceMaterialId} IS NOT NULL)`,
    ),
  ],
);

// What an assessment does in the grading rule. The substitute and the
// complementary exam are normal assessments with another role.
export const assessmentRoles = ["regular", "substitute", "complementary"] as const;

// An exam or assignment that counts toward the grade: name, kind and weight
// (stage 2), grade, maximum and parent component (stage 3). The date lives in
// the linked event; an assessment without a known date has no event yet, but
// keeps its kind.
export const assessments = sqliteTable(
  "assessments",
  {
    id: id(),
    // Same reason as in schedule_slots: lets the composite foreign keys check
    // that the course and the source file belong to the same term.
    termId: text()
      .notNull()
      .references(() => terms.id, { onDelete: "restrict" }),
    courseId: text().notNull(),
    name: text().notNull(),
    nameKey: text().notNull(),
    kind: text({ enum: assessmentKinds }).notNull(),
    // Fraction of the final grade, as in the grading rule (0.3 = 30%).
    // Empty when the plan does not say: the AI never invents a weight.
    weight: real(),
    eventId: text(),
    sourceMaterialId: text(),
    sourcePage: integer(),
    createdAt: createdAt(),
    grade: real(), // empty = no grade yet
    maxGrade: real(), // empty = the scale of the grading rule
    // Id of the component of courses.grading_rule this assessment is an item
    // of (a sprint inside the project). Empty = it is a component itself. No
    // foreign key is possible: components live in the rule's JSON.
    parentComponentId: text(),
    // The student missed this exam; only then a "replaces_missed" substitute
    // exam takes its place.
    missed: integer({ mode: "boolean" }).notNull().default(false),
    role: text({ enum: assessmentRoles }).notNull().default("regular"),
    // Id of this assessment in courses.grading_rule: the component, or the
    // item of a component. The rule finds the assessment by this key, never by
    // the name, so renaming is safe. Empty = not linked to the rule.
    ruleKey: text(),
  },
  (t) => [
    foreignKey({
      name: "assessments_course_in_term_fk",
      columns: [t.courseId, t.termId],
      foreignColumns: [courses.id, courses.termId],
    }).onDelete("restrict"),
    foreignKey({
      name: "assessments_source_in_term_fk",
      columns: [t.sourceMaterialId, t.termId],
      foreignColumns: [materials.id, materials.termId],
    }).onDelete("restrict"),
    // The event is of the same course and of the same kind. Changing the kind
    // of a dated assessment unlinks the event, updates both and links again
    // (db/calendar.ts), because SQLite checks this key after every statement.
    foreignKey({
      name: "assessments_event_in_course_fk",
      columns: [t.eventId, t.courseId, t.kind],
      foreignColumns: [events.id, events.courseId, events.kind],
    }).onDelete("restrict"),
    uniqueIndex("assessments_course_id_name_key_unique").on(t.courseId, t.nameKey),
    // Two regular assessments cannot be the same component of the rule.
    uniqueIndex("assessments_course_id_rule_key_unique")
      .on(t.courseId, t.ruleKey)
      .where(sql`${t.role} = 'regular'`),
    // One assessment per event, at most.
    uniqueIndex("assessments_event_id_unique").on(t.eventId),
    check("assessments_kind_known", oneOf(t.kind, assessmentKinds)),
    check("assessments_grade_range", sql`${t.grade} IS NULL OR ${t.grade} >= 0`),
    check("assessments_max_grade_positive", sql`${t.maxGrade} IS NULL OR ${t.maxGrade} > 0`),
    check("assessments_parent_component_filled", sql`${t.parentComponentId} IS NULL OR length(${t.parentComponentId}) > 0`),
    check("assessments_role_known", oneOf(t.role, assessmentRoles)),
    check("assessments_rule_key_filled", sql`${t.ruleKey} IS NULL OR length(${t.ruleKey}) > 0`),
    check("assessments_missed_boolean", sql`${t.missed} IN (0, 1)`),
    check("assessments_weight_range", sql`${t.weight} IS NULL OR (${t.weight} > 0 AND ${t.weight} <= 1)`),
    check(
      "assessments_source_page",
      sql`${t.sourcePage} IS NULL OR (${t.sourcePage} >= 1 AND ${t.sourceMaterialId} IS NOT NULL)`,
    ),
  ],
);

// AI reading of a material (AGENTS.md, section 10, "Estados da leitura da IA").
export const aiJobFlows = ["schedule", "syllabus"] as const;
export type AiJobFlow = (typeof aiJobFlows)[number];

export const aiJobStatuses = [
  "pending",
  "running",
  "awaiting_review",
  "failed",
  "completed",
  "discarded",
] as const;
export type AiJobStatus = (typeof aiJobStatuses)[number];

// Why the last attempt failed: the AiError kinds (src/ai/provider.ts) plus an
// answer outside the format. Only the kind and a short message are kept,
// never the file content or the raw AI answer.
export const aiJobErrorKinds = ["rate_limit", "network", "server", "permanent", "invalid_response"] as const;
export type AiJobErrorKind = (typeof aiJobErrorKinds)[number];
export const AI_JOB_ERROR_MAX = 300;

export const aiJobs = sqliteTable(
  "ai_jobs",
  {
    id: id(),
    materialId: text()
      .notNull()
      .references(() => materials.id, { onDelete: "restrict" }),
    flow: text({ enum: aiJobFlows }).notNull(),
    status: text({ enum: aiJobStatuses }).notNull().default("pending"),
    // Failures from rate limit, network or server (up to 5).
    attempts: integer().notNull().default(0),
    // Answers outside the expected format (one extra try).
    invalidResponses: integer().notNull().default(0),
    // Instant (ms, UTC) before which the processor must not try again.
    nextAttemptAt: integer({ mode: "timestamp_ms" }),
    // The full reading, validated by Zod, waiting for review. Stages 3 and 4
    // reuse the parts stage 2 does not save (grading rule, topics, absences).
    draft: text({ mode: "json" }),
    // Last error: its kind and a short message in Portuguese, shown with the
    // manual entry option. Both set or both empty.
    errorKind: text({ enum: aiJobErrorKinds }),
    error: text(),
    createdAt: createdAt(),
    updatedAt: integer({ mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    index("ai_jobs_status_next_attempt_idx").on(t.status, t.nextAttemptAt),
    // A material has at most one reading in progress or waiting for review.
    uniqueIndex("ai_jobs_one_open_per_material")
      .on(t.materialId)
      .where(sql`${t.status} IN ('pending', 'running', 'awaiting_review')`),
    check("ai_jobs_flow_known", oneOf(t.flow, aiJobFlows)),
    check("ai_jobs_status_known", oneOf(t.status, aiJobStatuses)),
    check("ai_jobs_counters", sql`${t.attempts} >= 0 AND ${t.invalidResponses} >= 0`),
    check("ai_jobs_draft_json", sql`${t.draft} IS NULL OR json_valid(${t.draft})`),
    check("ai_jobs_review_has_draft", sql`${t.status} <> 'awaiting_review' OR ${t.draft} IS NOT NULL`),
    check("ai_jobs_error_kind_known", sql`${t.errorKind} IS NULL OR ${oneOf(t.errorKind, aiJobErrorKinds)}`),
    check(
      "ai_jobs_error_short",
      sql`(${t.errorKind} IS NULL) = (${t.error} IS NULL) AND (${t.error} IS NULL OR length(${t.error}) <= ${sql.raw(String(AI_JOB_ERROR_MAX))})`,
    ),
  ],
);

// Lets a single processor take AI jobs (stage 2, step 7). One row per lock:
// whoever holds it renews `expiresAt` while running; another processor takes
// over only after it expires.
export const processorLocks = sqliteTable(
  "processor_locks",
  {
    name: text().primaryKey(),
    ownerId: text().notNull(),
    // Instants in ms, UTC.
    acquiredAt: integer({ mode: "timestamp_ms" }).notNull(),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
  },
  (t) => [check("processor_locks_expires_after_acquired", sql`${t.expiresAt} > ${t.acquiredAt}`)],
);

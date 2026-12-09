import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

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

export const users = sqliteTable("users", {
  id: id(),
  name: text().notNull(),
  // Optional until login exists (stage 10).
  email: text(),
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
  },
  (t) => [
    uniqueIndex("courses_term_id_name_key_unique").on(t.termId, t.nameKey),
    // Target of the composite foreign key in materials. `id` alone is already
    // unique; the pair exists so SQLite can check "course of this term".
    uniqueIndex("courses_id_term_id_unique").on(t.id, t.termId),
  ],
);

// Matches the material state diagram (AGENTS.md, section 10).
export const reviewStatuses = [
  "uploaded",
  "processing",
  "awaiting_review",
  "failed",
  "confirmed",
  "discarded",
] as const;
export type ReviewStatus = (typeof reviewStatuses)[number];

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
    reviewStatus: text({ enum: reviewStatuses }).notNull(),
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
  ],
);

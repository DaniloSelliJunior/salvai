import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { nameFields } from "../domain/name-key";
import type { CourseInput, TermInput } from "../domain/schemas";
import type { Db } from "./open";
import { courses, materials, terms } from "./schema";

export type Term = typeof terms.$inferSelect;
export type Course = typeof courses.$inferSelect;

export type SaveResult<T> = { ok: true; value: T } | { ok: false; reason: "duplicate_name" | "not_found" };

// A unique index refused the row: the name (name_key) is already taken.
export function isUniqueViolation(error: unknown) {
  return (error as { code?: string } | null)?.code === "SQLITE_CONSTRAINT_UNIQUE";
}

function save<T>(write: () => T | undefined): SaveResult<T> {
  try {
    const value = write();
    return value ? { ok: true, value } : { ok: false, reason: "not_found" };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, reason: "duplicate_name" };
    throw error;
  }
}

// ---- Terms ----

export function listUserTerms(db: Db, userId: string): Term[] {
  return db
    .select()
    .from(terms)
    .where(eq(terms.userId, userId))
    .orderBy(desc(terms.startDate), asc(terms.createdAt))
    .all();
}

export function createTerm(db: Db, userId: string, input: TermInput) {
  return save(() =>
    db
      .insert(terms)
      .values({
        userId,
        ...nameFields(input.name),
        startDate: input.startDate,
        endDate: input.endDate,
      })
      .returning()
      .get(),
  );
}

export function renameTerm(db: Db, userId: string, termId: string, name: string) {
  return save(() =>
    db
      .update(terms)
      .set(nameFields(name))
      .where(and(eq(terms.id, termId), eq(terms.userId, userId)))
      .returning()
      .get(),
  );
}

// ---- Courses ----

// Oldest first: the position gives each course its color dot. Ties on the
// millisecond fall back to rowid, SQLite's insertion order.
export function listTermCourses(db: Db, termId: string): Course[] {
  return db
    .select()
    .from(courses)
    .where(eq(courses.termId, termId))
    .orderBy(asc(courses.createdAt), sql`${courses}.rowid`)
    .all();
}

// The course, only if its term belongs to the user.
export function findUserCourse(db: Db, userId: string, courseId: string) {
  return db
    .select({ course: courses })
    .from(courses)
    .innerJoin(terms, eq(terms.id, courses.termId))
    .where(and(eq(courses.id, courseId), eq(terms.userId, userId)))
    .get()?.course;
}

export function createCourse(db: Db, termId: string, input: CourseInput) {
  return save(() =>
    db
      .insert(courses)
      .values({ termId, ...nameFields(input.name), professor: input.professor })
      .returning()
      .get(),
  );
}

export function renameCourse(db: Db, userId: string, courseId: string, name: string) {
  return save(() => {
    if (!findUserCourse(db, userId, courseId)) return undefined;
    return db
      .update(courses)
      .set(nameFields(name))
      .where(eq(courses.id, courseId))
      .returning()
      .get();
  });
}

// ---- Materials shown on screens ----

export function listCourseMaterials(db: Db, courseId: string) {
  return db
    .select()
    .from(materials)
    .where(eq(materials.courseId, courseId))
    .orderBy(desc(materials.uploadedAt))
    .all();
}

// Files of the term that belong to no course (schedule, academic calendar).
export function listTermWideMaterials(db: Db, termId: string) {
  return db
    .select()
    .from(materials)
    .where(and(eq(materials.termId, termId), isNull(materials.courseId)))
    .orderBy(desc(materials.uploadedAt))
    .all();
}

export function countMaterialsByCourse(db: Db, termId: string): Map<string, number> {
  const rows = db
    .select({ courseId: materials.courseId, total: count() })
    .from(materials)
    .where(eq(materials.termId, termId))
    .groupBy(materials.courseId)
    .all();
  return new Map(rows.flatMap((r) => (r.courseId ? [[r.courseId, r.total]] : [])));
}

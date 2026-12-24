import { and, count, eq, isNotNull, or, sql } from "drizzle-orm";
import { nameFields } from "../domain/name-key";
import type { CourseContents } from "../domain/removal-text";
import type { CourseInput } from "../domain/schemas";
import type { Db } from "./open";
import { assessments, courses, events, lessons, materials, scheduleSlots } from "./schema";
import { findUserCourse, save } from "./terms";

// Edit and delete a course (docs/especificacao.md, section 8). Each write is one
// transaction that checks the owner first.

export function updateCourse(db: Db, userId: string, courseId: string, input: CourseInput) {
  return save(() =>
    db.transaction(
      (tx) => {
        if (!findUserCourse(tx, userId, courseId)) return undefined;
        return tx
          .update(courses)
          .set({ ...nameFields(input.name), professor: input.professor })
          .where(eq(courses.id, courseId))
          .returning()
          .get();
      },
      { behavior: "immediate" },
    ),
  );
}

// What goes with the course and how many files stay in the term, for the
// question before deleting.
export function courseContents(db: Db, courseId: string): CourseContents {
  const graded = db
    .select({ total: count(), graded: count(assessments.grade) })
    .from(assessments)
    .where(eq(assessments.courseId, courseId))
    .get()!;
  const classes = db
    .select({
      total: count(),
      marked: count(lessons.attendance),
      corrected: sql<number>`coalesce(sum(${isNotNull(lessons.hoursOverride)}), 0)`,
      typed: sql<number>`coalesce(sum(${or(isNotNull(lessons.attendance), isNotNull(lessons.hoursOverride))}), 0)`,
    })
    .from(lessons)
    .where(eq(lessons.courseId, courseId))
    .get()!;
  const slots = db.select({ total: count() }).from(scheduleSlots).where(eq(scheduleSlots.courseId, courseId)).get()!;
  const files = db.select({ total: count() }).from(materials).where(eq(materials.courseId, courseId)).get()!;
  const course = db.select({ rule: courses.gradingRule, workload: courses.workloadHours, minimum: courses.minimumAttendance }).from(courses).where(eq(courses.id, courseId)).get();
  return {
    assessments: graded.total,
    graded: graded.graded,
    slots: slots.total,
    lessons: classes.total,
    typed: classes.typed,
    withCorrectedHours: classes.corrected,
    rule: course?.rule != null,
    workload: course?.workload != null,
    minimumAttendance: course?.minimum != null,
    files: files.total,
  };
}

// Everything of the course goes with it, in the order the RESTRICT keys ask
// for; its files become files of the term. Returns the term, or undefined
// when the course is not the user's.
export function deleteCourse(db: Db, userId: string, courseId: string): string | undefined {
  return db.transaction(
    (tx) => {
      const course = findUserCourse(tx, userId, courseId);
      if (!course) return undefined;
      tx.delete(assessments).where(eq(assessments.courseId, courseId)).run();
      tx.delete(events).where(eq(events.courseId, courseId)).run();
      tx.delete(lessons).where(eq(lessons.courseId, courseId)).run();
      tx.delete(scheduleSlots).where(eq(scheduleSlots.courseId, courseId)).run();
      tx.update(materials)
        .set({ courseId: null })
        .where(and(eq(materials.courseId, courseId), eq(materials.termId, course.termId)))
        .run();
      tx.delete(courses).where(eq(courses.id, courseId)).run();
      return course.termId;
    },
    { behavior: "immediate" },
  );
}

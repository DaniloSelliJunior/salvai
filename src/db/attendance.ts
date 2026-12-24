import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { lessonHours, tooManyHoursMessage } from "../domain/attendance";
import type { Tx } from "./lessons";
import type { Db } from "./open";
import { type attendanceMarks, courses, lessons, scheduleSlots, terms } from "./schema";

// The attendance mark and the corrected length of one lesson (docs/especificacao.md,
// section 9). Each write checks the owner in its own transaction.

export type AttendanceMark = (typeof attendanceMarks)[number];

export type LessonWrite =
  | { ok: true; termId: string; courseId: string }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "invalid"; field: "form" | "hours"; message: string };

const invalid = (field: "form" | "hours", message: string): LessonWrite => ({ ok: false, reason: "invalid", field, message });

function findLesson(tx: Tx, userId: string, lessonId: string) {
  const row = tx
    .select({
      lesson: lessons,
      termId: courses.termId,
      startTime: scheduleSlots.startTime,
      endTime: scheduleSlots.endTime,
    })
    .from(lessons)
    .innerJoin(scheduleSlots, eq(scheduleSlots.id, lessons.slotId))
    .innerJoin(courses, eq(courses.id, lessons.courseId))
    .innerJoin(terms, eq(terms.id, courses.termId))
    .where(and(eq(lessons.id, lessonId), eq(terms.userId, userId)))
    .get();
  return row && { lesson: row.lesson, termId: row.termId, slotHours: lessonHours(row.startTime, row.endTime) };
}

// `mark` null clears it, on any date. Any other mark only until `today`,
// today included. The hours are kept only for "partial".
export function setLessonMark(
  db: Db,
  userId: string,
  lessonId: string,
  { mark, absenceHours, today }: { mark: AttendanceMark | null; absenceHours: number | null; today: string },
): LessonWrite {
  return db.transaction(
    (tx): LessonWrite => {
      const found = findLesson(tx, userId, lessonId);
      if (!found) return { ok: false, reason: "not_found" };
      const { lesson, termId, slotHours } = found;
      if (mark !== null && lesson.date > today)
        return invalid("form", "Esta aula ainda não aconteceu. Marque a partir do dia dela.");
      const partial = mark === "partial";
      if (partial) {
        const hours = lesson.hoursOverride ?? slotHours;
        if (absenceHours === null) return invalid("hours", "Informe quantas horas você faltou.");
        if (absenceHours > hours) return invalid("hours", tooManyHoursMessage(hours));
      }
      tx.update(lessons)
        .set({ attendance: mark, absenceHours: partial ? absenceHours : null })
        .where(eq(lessons.id, lessonId))
        .run();
      return { ok: true, termId, courseId: lesson.courseId };
    },
    { behavior: "immediate" },
  );
}

// Marks as attended the given lessons of one course that have no mark and are
// before `today` (today's may still be to come). A mark, "Não teve aula"
// included, is never replaced; a lesson that got one meanwhile is left alone.
export function markLessonsAttended(
  db: Db,
  userId: string,
  courseId: string,
  lessonIds: string[],
  today: string,
): LessonWrite {
  return db.transaction(
    (tx): LessonWrite => {
      const course = tx
        .select({ termId: courses.termId })
        .from(courses)
        .innerJoin(terms, eq(terms.id, courses.termId))
        .where(and(eq(courses.id, courseId), eq(terms.userId, userId)))
        .get();
      if (!course) return { ok: false, reason: "not_found" };
      tx.update(lessons)
        .set({ attendance: "attended" })
        .where(
          and(
            eq(lessons.courseId, courseId),
            inArray(lessons.id, lessonIds),
            isNull(lessons.attendance),
            lt(lessons.date, today),
          ),
        )
        .run();
      return { ok: true, termId: course.termId, courseId };
    },
    { behavior: "immediate" },
  );
}

// `hours` null goes back to the length of the slot. Refused, in both cases,
// when it would leave the lesson shorter than the partial absence in it.
export function setLessonHours(db: Db, userId: string, lessonId: string, hours: number | null): LessonWrite {
  return db.transaction(
    (tx): LessonWrite => {
      const found = findLesson(tx, userId, lessonId);
      if (!found) return { ok: false, reason: "not_found" };
      const { lesson, termId, slotHours } = found;
      const missed = lesson.attendance === "partial" ? (lesson.absenceHours ?? 0) : 0;
      if (missed > (hours ?? slotHours))
        return invalid(
          "hours",
          `Você marcou ${missed} h de falta nesta aula. Mude a falta antes de deixar a aula com ${hours ?? slotHours} h.`,
        );
      tx.update(lessons).set({ hoursOverride: hours }).where(eq(lessons.id, lessonId)).run();
      return { ok: true, termId, courseId: lesson.courseId };
    },
    { behavior: "immediate" },
  );
}

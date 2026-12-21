import { and, asc, desc, eq, sql } from "drizzle-orm";
import { type CourseLesson, lessonHours } from "../domain/attendance";
import { defaultGradingRule } from "../domain/grading/default-rule";
import { parseGradeText } from "../domain/grading/grade-text";
import { type GradingRule, gradingRuleSchema } from "../domain/grading/rule";
import { readingDraft } from "../domain/reading-review";
import type { AssessmentKind } from "../domain/schemas";
import type { Tx } from "./lessons";
import type { Db } from "./open";
import {
  aiJobs,
  assessments,
  type assessmentRoles,
  type attendanceMarks,
  courses,
  events,
  lessons,
  materials,
  scheduleSlots,
  terms,
} from "./schema";

// Grades and attendance of a course (AGENTS.md, stage 3). Every function
// takes the user and answers "not found" for anything that is not theirs.

export type GradeAssessment = {
  id: string;
  name: string;
  kind: AssessmentKind;
  role: (typeof assessmentRoles)[number];
  ruleKey: string | null;
  weight: number | null;
  grade: number | null;
  maxGrade: number | null; // null = the scale of the rule
  missed: boolean;
  date: string | null;
};

export type CourseGrades = {
  course: typeof courses.$inferSelect;
  assessments: GradeAssessment[];
  // The saved rule, or the default one built in memory (isDefaultRule). Null:
  // no saved rule and no assessment with a weight.
  rule: GradingRule | null;
  isDefaultRule: boolean;
  // courses.grading_rule holds something this version cannot read.
  savedRuleInvalid: boolean;
  minimumAttendance: number | null;
  workloadHours: number | null;
  lessons: CourseLesson[];
  // The rule as copied from the plan by the AI (plain text), with its source.
  planRule: { text: string; page: number | null; materialId: string } | null;
};

function findCourse(db: Db | Tx, userId: string, courseId: string) {
  return db
    .select({ course: courses })
    .from(courses)
    .innerJoin(terms, eq(terms.id, courses.termId))
    .where(and(eq(courses.id, courseId), eq(terms.userId, userId)))
    .get()?.course;
}

export function findCourseGrades(db: Db, userId: string, courseId: string): CourseGrades | undefined {
  const course = findCourse(db, userId, courseId);
  if (!course) return undefined;

  const rows: GradeAssessment[] = db
    .select({
      id: assessments.id,
      name: assessments.name,
      kind: assessments.kind,
      role: assessments.role,
      ruleKey: assessments.ruleKey,
      weight: assessments.weight,
      grade: assessments.grade,
      maxGrade: assessments.maxGrade,
      missed: assessments.missed,
      date: events.date,
    })
    .from(assessments)
    .leftJoin(events, eq(events.id, assessments.eventId))
    .where(eq(assessments.courseId, course.id))
    .orderBy(sql`${events.date} IS NULL`, asc(events.date), asc(assessments.nameKey))
    .all();

  const saved = course.gradingRule === null ? null : gradingRuleSchema.safeParse(course.gradingRule);
  const isDefaultRule = !saved?.success;
  return {
    course,
    assessments: rows,
    rule: saved?.success ? saved.data : defaultGradingRule(rows.filter((row) => row.role === "regular")),
    isDefaultRule,
    savedRuleInvalid: saved !== null && !saved.success,
    minimumAttendance: course.minimumAttendance,
    workloadHours: course.workloadHours,
    lessons: listLessons(db, course.id),
    planRule: findPlanRule(db, course.id),
  };
}

function listLessons(db: Db, courseId: string): CourseLesson[] {
  return db
    .select({
      id: lessons.id,
      date: lessons.date,
      attendance: lessons.attendance,
      absenceHours: lessons.absenceHours,
      hoursOverride: lessons.hoursOverride,
      startTime: scheduleSlots.startTime,
      endTime: scheduleSlots.endTime,
    })
    .from(lessons)
    .innerJoin(scheduleSlots, eq(scheduleSlots.id, lessons.slotId))
    .where(eq(lessons.courseId, courseId))
    .orderBy(asc(lessons.date), asc(scheduleSlots.startTime))
    .all()
    .map((row) => toCourseLesson(row));
}

function toCourseLesson(row: {
  id: string;
  date: string;
  attendance: (typeof attendanceMarks)[number] | null;
  absenceHours: number | null;
  hoursOverride: number | null;
  startTime: string;
  endTime: string;
}): CourseLesson {
  const hours = lessonHours(row.startTime, row.endTime);
  const { id, date, startTime, endTime, hoursOverride } = row;
  const base = { id, date, startTime, endTime, hours, hoursOverride };
  // "Partial" without the hours: the whole lesson, not to promise too much.
  if (row.attendance === "partial")
    return { ...base, mark: "partial", absenceHours: row.absenceHours ?? hoursOverride ?? hours };
  return { ...base, mark: row.attendance };
}

// From the last confirmed reading of a plan that gave this course an
// assessment. Not by the course of the file: the student may have linked the
// plan to another course in the review.
function findPlanRule(db: Db, courseId: string): CourseGrades["planRule"] {
  const readings = db
    .selectDistinct({ materialId: materials.id, draft: aiJobs.draft, updatedAt: aiJobs.updatedAt })
    .from(aiJobs)
    .innerJoin(materials, eq(materials.id, aiJobs.materialId))
    .innerJoin(assessments, eq(assessments.sourceMaterialId, materials.id))
    .where(and(eq(assessments.courseId, courseId), eq(aiJobs.flow, "syllabus"), eq(aiJobs.status, "completed")))
    .orderBy(desc(aiJobs.updatedAt))
    .all();
  for (const { materialId, draft } of readings) {
    const rule = readingDraft("syllabus", draft)?.gradingRule;
    if (rule) return { text: rule.text, page: rule.page, materialId };
  }
  return null;
}

// ---- Writes: each one in a transaction that checks the owner first ----

export type GradeWrite = { ok: true } | { ok: false; reason: "not_found" } | { ok: false; reason: "invalid"; message: string };

const DONE: GradeWrite = { ok: true };
const NOT_FOUND: GradeWrite = { ok: false, reason: "not_found" };

function findAssessment(tx: Tx, userId: string, assessmentId: string) {
  return tx
    .select({ assessment: assessments, rule: courses.gradingRule })
    .from(assessments)
    .innerJoin(courses, eq(courses.id, assessments.courseId))
    .innerJoin(terms, eq(terms.id, courses.termId))
    .where(and(eq(assessments.id, assessmentId), eq(terms.userId, userId)))
    .get();
}

// The maximum is the assessment's own or, without one, the scale of the rule.
export function setGrade(db: Db, userId: string, assessmentId: string, text: string): GradeWrite {
  return db.transaction(
    (tx): GradeWrite => {
      const found = findAssessment(tx, userId, assessmentId);
      if (!found) return NOT_FOUND;
      const rule = gradingRuleSchema.safeParse(found.rule);
      const max = found.assessment.maxGrade ?? (rule.success ? rule.data.scale : 10);
      const reading = parseGradeText(text, max);
      if (!reading.ok) return { ok: false, reason: "invalid", message: reading.message };
      tx.update(assessments).set({ grade: reading.grade }).where(eq(assessments.id, assessmentId)).run();
      return DONE;
    },
    { behavior: "immediate" },
  );
}

// The grade, if there is one, stays saved and is ignored while the exam is
// marked as missed, so unmarking a mistake brings it back.
export function setMissed(db: Db, userId: string, assessmentId: string, missed: boolean): GradeWrite {
  return db.transaction(
    (tx): GradeWrite => {
      const found = findAssessment(tx, userId, assessmentId);
      if (!found) return NOT_FOUND;
      if (found.assessment.kind !== "exam" || found.assessment.role !== "regular")
        return { ok: false, reason: "invalid", message: "Só uma prova normal pode ser marcada como perdida." };
      tx.update(assessments).set({ missed }).where(eq(assessments.id, assessmentId)).run();
      return DONE;
    },
    { behavior: "immediate" },
  );
}

export function saveGradingRule(db: Db, userId: string, courseId: string, rule: GradingRule): GradeWrite {
  return updateCourse(db, userId, courseId, { gradingRule: rule });
}

export type AttendanceSettings = { workloadHours: number | null; minimumAttendance: number | null };

export function saveAttendanceSettings(db: Db, userId: string, courseId: string, input: AttendanceSettings): GradeWrite {
  return updateCourse(db, userId, courseId, input);
}

function updateCourse(db: Db, userId: string, courseId: string, values: Partial<typeof courses.$inferInsert>): GradeWrite {
  return db.transaction(
    (tx): GradeWrite => {
      if (!findCourse(tx, userId, courseId)) return NOT_FOUND;
      tx.update(courses).set(values).where(eq(courses.id, courseId)).run();
      return DONE;
    },
    { behavior: "immediate" },
  );
}

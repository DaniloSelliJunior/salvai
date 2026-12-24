import { and, asc, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { type CourseLesson, lessonHours } from "../domain/attendance";
import { defaultGradingRule } from "../domain/grading/default-rule";
import { parseGradeText } from "../domain/grading/grade-text";
import { type GradingRule, gradingRuleSchema } from "../domain/grading/rule";
import { type RuleLinks, foreignLink, linkProblems } from "../domain/grading/rule-editor";
import { readingDraft } from "../domain/reading-review";
import type { AssessmentKind } from "../domain/schemas";
import { confirmedCourseId } from "./ai-jobs";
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
  scheduleSlots,
  terms,
} from "./schema";

// Grades and attendance of a course (docs/especificacao.md, section 7.6.1). Every function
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
    rule: saved?.success ? withCurrentNames(saved.data, rows) : defaultGradingRule(rows.filter((row) => row.role === "regular")),
    isDefaultRule,
    savedRuleInvalid: saved !== null && !saved.success,
    minimumAttendance: course.minimumAttendance,
    workloadHours: course.workloadHours,
    lessons: listLessons(db, course.id),
    planRule: findPlanRule(db, course.id),
  };
}

// An item of a group is an assessment, and shows its current name. The rule
// keeps the name it had when saved, for an item whose assessment was removed.
function withCurrentNames(rule: GradingRule, rows: GradeAssessment[]): GradingRule {
  const names = new Map(rows.flatMap((row) => (row.role === "regular" && row.ruleKey !== null ? [[row.ruleKey, row.name]] : [])));
  return {
    ...rule,
    components: rule.components.map((component) =>
      component.items
        ? { ...component, items: component.items.map((item) => ({ ...item, name: names.get(item.id) ?? item.name })) }
        : component,
    ),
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

// From the last plan confirmed for this course in the review (the draft says
// which one). Not by the course of the file: the student may have linked the
// plan to another. A reading confirmed before the draft kept the course is
// found by an assessment it gave to this one.
export function findPlanRule(db: Db, courseId: string): CourseGrades["planRule"] {
  const readings = db
    .select({ materialId: aiJobs.materialId, draft: aiJobs.draft })
    .from(aiJobs)
    .where(
      and(
        eq(aiJobs.flow, "syllabus"),
        eq(aiJobs.status, "completed"),
        or(
          eq(confirmedCourseId, courseId),
          and(
            isNull(confirmedCourseId),
            inArray(
              aiJobs.materialId,
              db.select({ id: assessments.sourceMaterialId }).from(assessments).where(eq(assessments.courseId, courseId)),
            ),
          ),
        ),
      ),
    )
    .orderBy(desc(aiJobs.updatedAt))
    .all();
  for (const { materialId, draft } of readings) {
    const rule = readingDraft("syllabus", draft)?.gradingRule;
    if (rule) return { text: rule.text, page: rule.page, materialId };
  }
  return null;
}

// ---- Writes: each one in a transaction that checks the owner first ----

// `field`: the field of the form the message is about, when it is not the
// only one.
export type GradeWrite =
  | { ok: true }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "invalid"; message: string; field?: string };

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

// The rule and the assessment behind each part of it, all or nothing. Only
// role and rule_key of the assessments change: grade, maximum grade and
// missed exam stay as they are.
export function saveGradingRuleWithLinks(
  db: Db,
  userId: string,
  courseId: string,
  rule: GradingRule,
  links: RuleLinks,
): GradeWrite {
  return db.transaction(
    (tx): GradeWrite => {
      const course = findCourse(tx, userId, courseId);
      return course ? saveGradingRuleIn(tx, course, rule, links) : NOT_FOUND;
    },
    { behavior: "immediate" },
  );
}

// Inside a transaction already open (the review of a plan saves the
// assessments and the rule together). Writes nothing when it refuses.
export function saveGradingRuleIn(
  tx: Tx,
  course: Pick<typeof courses.$inferSelect, "id" | "minimumAttendance">,
  rule: GradingRule,
  links: RuleLinks,
): GradeWrite {
  const invalid = (message: string, field?: string): GradeWrite => ({ ok: false, reason: "invalid", message, field });

  const foreign = foreignLink(rule, links);
  if (foreign) return invalid(foreign);
  const own = tx
    .select({ id: assessments.id, name: assessments.name, kind: assessments.kind })
    .from(assessments)
    .where(eq(assessments.courseId, course.id))
    .all();
  const [problem] = linkProblems(rule.components, links, own);
  if (problem) return invalid(problem.message, problem.field);

  // The rule holds a copy; the course is the only source of the number.
  const required = rule.complementary?.minimumAttendance;
  if (required !== undefined && required !== course.minimumAttendance)
    return invalid("A presença mínima da disciplina mudou. Recarregue a página e salve de novo.", "complementary.attendance");

  tx.update(courses).set({ gradingRule: rule }).where(eq(courses.id, course.id)).run();
  // First every link goes away, then the chosen ones come back: two
  // assessments may swap parts, and the unique index allows no moment
  // with the same rule_key twice.
  tx.update(assessments).set({ role: "regular", ruleKey: null }).where(eq(assessments.courseId, course.id)).run();
  const set = (id: string, values: Partial<typeof assessments.$inferInsert>) =>
    tx.update(assessments).set(values).where(eq(assessments.id, id)).run();
  for (const [leaf, id] of Object.entries(links.leafLinks)) set(id, { ruleKey: leaf });
  if (links.substituteAssessmentId) set(links.substituteAssessmentId, { role: "substitute" });
  if (links.complementaryAssessmentId) set(links.complementaryAssessmentId, { role: "complementary" });
  return DONE;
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

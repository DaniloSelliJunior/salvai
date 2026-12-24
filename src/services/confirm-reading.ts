import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { closeReadingIn, findUserReading, setConfirmedCourseIn } from "../db/ai-jobs";
import { saveGradingRuleIn } from "../db/grades";
import { insertAssessmentIn, insertSlotIn, listCourseAssessments, updateAssessmentIn } from "../db/calendar";
import { syncTermLessonsIn } from "../db/lessons";
import type { Db } from "../db/open";
import { courses, scheduleSlots } from "../db/schema";
import { gradingRuleSchema } from "../domain/grading/rule";
import type { RuleLinks } from "../domain/grading/rule-editor";
import { nameFields, nameKey } from "../domain/name-key";
import { reviewMinimumAttendance, reviewProfessor } from "../domain/reading-course";
import { CREATE_COURSE, appliedChanges, matchAssessment, readingDraft, slotCourseKey, withoutMissingCourses } from "../domain/reading-review";
import { conflictFlags, newCourseKey, slotTimesOf } from "../domain/schedule-draft";
import { type AssessmentInput, type SlotInput, assessmentSchema, slotSchema, workloadHoursText } from "../domain/schemas";

// Confirms the review of an AI reading (docs/especificacao.md, section 7.3.3). The
// browser sends the items the student kept; nothing in it is trusted. Every
// value is checked again here with the manual entry rules (assessmentSchema,
// slotSchema, which go through isRealDate/toDayNumber), the names and
// conflicts against the database, and the courses against the term. Then
// everything is saved in ONE transaction, by the same inserts as the manual
// entry, and the reading becomes "completed". Any problem: nothing is saved,
// and the answer says which item failed.

export type ConfirmFailure =
  | { ok: false; reason: "not_found" }
  // Already confirmed, discarded or never read: a second click saves nothing.
  | { ok: false; reason: "not_awaiting" }
  | { ok: false; reason: "invalid"; form: string | null; items: Record<number, string> };

export type ConfirmResult =
  // `count`: created; `updated`: assessments the course already had and that
  // changed (always 0 for a schedule); `workloadSaved`: the course had no
  // workload and got the one of the plan; `courseDataSaved`: the
  // professor or the minimum attendance; `ruleSaved`: the grading rule too.
  | { ok: true; flow: "schedule" | "syllabus"; termId: string; courseId: string | null; count: number; updated: number; workloadSaved: boolean; courseDataSaved: boolean; ruleSaved: boolean }
  | ConfirmFailure;

// An assessment of the rule: an id of the course, or "new:N", the Nth item sent.
const assessmentRef = z.string().min(1).max(80);
const rulePayload = z.object({
  rule: gradingRuleSchema,
  links: z.strictObject({
    leafLinks: z.record(z.string().min(1).max(80), assessmentRef),
    substituteAssessmentId: assessmentRef.nullable(),
    complementaryAssessmentId: assessmentRef.nullable(),
  }),
  replaces: z.boolean(), // the student saw that the course already has a rule
});

const courseField = z
  .object({ value: z.string(), resolution: z.enum(["keep", "plan"]).nullable() })
  .default({ value: "", resolution: null });

const syllabusPayload = z.object({
  courseId: z.string(),
  workload: z.string().default(""),
  professor: courseField,
  minimumAttendance: courseField, // typed in %
  rule: rulePayload.nullable().default(null), // null: only the assessments
  items: z
    .array(
      z.object({
        name: z.string(),
        kind: z.string(),
        date: z.string(),
        weight: z.string(),
        page: z.number().int().min(1).nullable(),
        // Checked per item below, only when there is something to choose.
        resolution: z.string().nullable().default(null),
      }),
    )
    // May be empty: a plan equal to the course can still bring its workload.
    .max(100),
});

const schedulePayload = z.object({
  links: z.record(z.string(), z.string()),
  items: z
    .array(
      z.object({
        courseId: z.string().nullable(),
        newCourse: z.string().nullable(),
        weekday: z.number(),
        startTime: z.string(),
        endTime: z.string(),
        location: z.string(),
      }),
    )
    .min(1)
    .max(80),
});

const BAD_PAYLOAD: ConfirmFailure = {
  ok: false,
  reason: "invalid",
  form: "Não foi possível ler a revisão enviada. Recarregue a página.",
  items: {},
};

// Thrown inside the transaction to roll it back with a per-item answer.
class Refused extends Error {
  constructor(readonly failure: ConfirmFailure) {
    super("refused");
  }
}

const invalid = (items: Record<number, string>, form: string | null = null): ConfirmFailure => ({
  ok: false,
  reason: "invalid",
  form,
  items,
});

export function confirmReading(db: Db, userId: string, jobId: string, payload: unknown): ConfirmResult {
  const found = findUserReading(db, userId, jobId);
  if (!found) return { ok: false, reason: "not_found" };
  if (found.job.status !== "awaiting_review") return { ok: false, reason: "not_awaiting" };

  try {
    return db.transaction(
      (tx): ConfirmResult => {
        const result =
          found.job.flow === "syllabus"
            ? confirmSyllabus(tx, found, payload)
            : confirmSchedule(tx, found, payload);
        // Checked inside the transaction: of two confirmations at once, only
        // the first closes the reading; the second rolls back.
        if (!closeReadingIn(tx, found.job.id, "awaiting_review", "completed"))
          throw new Refused({ ok: false, reason: "not_awaiting" });
        return result;
      },
      { behavior: "immediate" },
    );
  } catch (error) {
    if (error instanceof Refused) return error.failure;
    throw error;
  }
}

type Found = NonNullable<ReturnType<typeof findUserReading>>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Valor inválido.";

function confirmSyllabus(tx: Tx, { job, material, term }: Found, payload: unknown): ConfirmResult {
  const parsed = syllabusPayload.safeParse(payload);
  if (!parsed.success) throw new Refused(BAD_PAYLOAD);
  const { courseId, items } = parsed.data;

  const course = tx
    .select()
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.termId, term.id)))
    .get();
  if (!course) throw new Refused(invalid({}, "Escolha uma disciplina deste semestre."));

  const workload = workloadHoursText.safeParse(parsed.data.workload);
  if (!workload.success) throw new Refused(invalid({}, firstIssue(workload.error)));

  // Decided again, by the same functions as the screen, against the course as
  // it is now.
  const professor = reviewProfessor(parsed.data.professor, course.professor);
  const attendance = reviewMinimumAttendance(parsed.data.minimumAttendance, course.minimumAttendance);
  for (const [label, field] of [["Professor(a)", professor], ["Presença mínima", attendance]] as const) {
    if (field.error) throw new Refused(invalid({}, field.error));
    if (field.pending) throw new Refused(invalid({}, `Escolha manter ou usar o do plano em ${label}.`));
  }
  const courseData = {
    ...(professor.toSave !== null && { professor: professor.toSave }),
    ...(attendance.toSave !== null && { minimumAttendance: attendance.toSave }),
  };
  const courseDataSaved = Object.keys(courseData).length > 0;

  const { rule } = parsed.data;
  if (rule && course.gradingRule !== null && !rule.replaces)
    throw new Refused(invalid({}, "A disciplina já tem uma regra de média salva. Confira a regra e confirme de novo para substituí-la."));

  if (items.length === 0 && !rule && !courseDataSaved && (workload.data === null || course.workloadHours !== null))
    throw new Refused(invalid({}, "Não há nada para salvar. Descarte a leitura."));

  const errors: Record<number, string> = {};
  const inputs: AssessmentInput[] = [];
  const schema = assessmentSchema(term);
  items.forEach((item, index) => {
    const result = schema.safeParse({ name: item.name, kind: item.kind, date: item.date, weight: item.weight });
    if (result.success) inputs[index] = result.data;
    else errors[index] = firstIssue(result.error);
  });

  // What each item means for the course is decided here, by the same function
  // as the screen, against what the database has now: the browser only sends
  // the values read and the student's choice.
  const byName = new Map(listCourseAssessments(tx, course.id).map((row) => [nameKey(row.name), row]));
  const seen = new Set<string>();
  const plans = inputs.map((input, index) => {
    const key = nameKey(input.name);
    if (seen.has(key)) errors[index] ??= `Há outra avaliação chamada "${input.name}" nesta leitura.`;
    seen.add(key);
    const { resolution: sent } = items[index];
    const resolution = sent === "keep" || sent === "plan" ? sent : null;
    const existing = byName.get(key);
    const match = matchAssessment(input, existing, resolution);
    if (match.type === "conflict" && resolution === null)
      errors[index] ??= `Escolha manter ou usar o do plano em ${existing?.name ?? input.name}.`;
    const changes = match.type === "fill" || match.type === "conflict" ? appliedChanges(match.changes, resolution) : [];
    return { existing, changes };
  });
  if (Object.keys(errors).length > 0) throw new Refused(invalid(errors));

  let count = 0;
  let updated = 0;
  const ids = plans.map(({ existing }) => existing?.id); // of the items sent
  inputs.forEach((input, index) => {
    const source = { materialId: material.id, page: items[index].page };
    const { existing, changes } = plans[index];
    if (!existing) {
      ids[index] = insertAssessmentIn(tx, course, input, source).id;
      count += 1;
    } else if (changes.length > 0) {
      // The name stays as the student has it. The source is where the date
      // was read, so it only changes along with the date.
      const next: AssessmentInput = { name: existing.name, kind: existing.kind, date: existing.date, weight: existing.weight };
      for (const change of changes) Object.assign(next, { [change.field]: change.to });
      const dated = changes.some((change) => change.field === "date");
      const result = updateAssessmentIn(tx, course, existing.id, next, dated ? source : undefined);
      if (!result.ok) throw new Error(`assessment ${existing.id} not updated: ${result.reason}`);
      updated += 1;
    }
  });
  const workloadSaved = saveWorkload(tx, course.id, workload.data);
  // Before the rule, which may ask for the minimum attendance of the course.
  if (courseDataSaved) tx.update(courses).set(courseData).where(eq(courses.id, course.id)).run();
  // Last, because it points to the assessments above. A refusal undoes them.
  if (rule) {
    const links = resolveLinks(rule.links, ids);
    const saved = links && saveGradingRuleIn(tx, { ...course, ...courseData }, rule.rule, links);
    if (!saved) throw new Refused(BAD_PAYLOAD);
    if (!saved.ok)
      throw new Refused(invalid({}, `Regra de média: ${saved.reason === "invalid" ? saved.message : "disciplina não encontrada."}`));
  }
  setConfirmedCourseIn(tx, job.id, course.id);
  return { ok: true, flow: job.flow, termId: term.id, courseId: course.id, count, updated, workloadSaved, courseDataSaved, ruleSaved: rule !== null };
}

// "new:N" becomes the id item N has now. Null: a position that was not sent.
function resolveLinks(links: RuleLinks, ids: readonly (string | undefined)[]): RuleLinks | null {
  let known = true;
  const resolve = (ref: string) => {
    const position = /^new:(\d+)$/.exec(ref);
    if (!position) return ref;
    const id = ids[Number(position[1])];
    known &&= id !== undefined;
    return id ?? ref;
  };
  const resolved: RuleLinks = {
    leafLinks: Object.fromEntries(Object.entries(links.leafLinks).map(([leaf, ref]) => [leaf, resolve(ref)])),
    substituteAssessmentId: links.substituteAssessmentId && resolve(links.substituteAssessmentId),
    complementaryAssessmentId: links.complementaryAssessmentId && resolve(links.complementaryAssessmentId),
  };
  return known ? resolved : null;
}

// The workload the student saw (and could correct) in the review. Only fills
// an empty field: what the student typed before, or an earlier plan set,
// stays, and the screen says so.
function saveWorkload(tx: Tx, courseId: string, hours: number | null): boolean {
  if (hours === null) return false;
  const result = tx
    .update(courses)
    .set({ workloadHours: hours })
    .where(and(eq(courses.id, courseId), isNull(courses.workloadHours)))
    .run();
  return result.changes > 0;
}

function confirmSchedule(tx: Tx, { job, material, term }: Found, payload: unknown): ConfirmResult {
  const parsed = schedulePayload.safeParse(payload);
  if (!parsed.success) throw new Refused(BAD_PAYLOAD);
  const { links, items } = parsed.data;

  // The proposed new courses (names, professors) come from the draft saved
  // by the processor, never from the browser.
  const stored = readingDraft("schedule", job.draft);
  if (!stored)
    throw new Refused(invalid({}, "Esta leitura não pode mais ser revisada. Descarte e leia de novo."));
  const termCourses = tx.select().from(courses).where(eq(courses.termId, term.id)).all();
  const courseIds = new Set(termCourses.map((course) => course.id));
  // The same view of the draft as the screen: a course deleted since then is proposed as new.
  const draft = withoutMissingCourses(stored, courseIds);
  const proposed = new Map(draft.newCourses.map((course) => [course.nameKey, course]));

  for (const [key, target] of Object.entries(links)) {
    if (!proposed.has(key) || (target !== CREATE_COURSE && !courseIds.has(target)))
      throw new Refused(invalid({}, "Uma disciplina escolhida não é deste semestre. Recarregue a página."));
  }

  const errors: Record<number, string> = {};
  const inputs: SlotInput[] = [];
  const schema = slotSchema(term);
  const keys = items.map((item, index) => {
    const known = item.courseId !== null ? courseIds.has(item.courseId) : proposed.has(item.newCourse ?? "");
    if (!known || (item.courseId !== null) === (item.newCourse !== null)) {
      errors[index] = "Disciplina não encontrada neste semestre.";
      return null;
    }
    const result = schema.safeParse({
      weekday: String(item.weekday),
      startTime: item.startTime,
      endTime: item.endTime,
      location: item.location,
      validFrom: "",
      validUntil: "",
    });
    if (result.success) inputs[index] = result.data;
    else errors[index] = firstIssue(result.error);
    return slotCourseKey(item, links);
  });

  // Conflicts: among the slots sent and with every slot already saved in the
  // term (the same rule as the manual entry and the review screen).
  const times = items.map((_, index) =>
    inputs[index] && keys[index] ? slotTimesOf({ ...inputs[index], courseKey: keys[index] }) : null,
  );
  const saved = tx
    .select({
      courseId: scheduleSlots.courseId,
      weekday: scheduleSlots.weekday,
      startTime: scheduleSlots.startTime,
      endTime: scheduleSlots.endTime,
      validFrom: scheduleSlots.validFrom,
      validUntil: scheduleSlots.validUntil,
    })
    .from(scheduleSlots)
    .where(eq(scheduleSlots.termId, term.id))
    .all();
  conflictFlags(times, saved, term).forEach((flags, index) => {
    if (flags.length > 0) errors[index] ??= flags[0].message;
  });

  // A new course whose name the term got in the meantime: link instead.
  const toCreate = new Set(
    keys.filter((key): key is string => key !== null && key.startsWith(newCourseKey(""))).map((key) => key.slice(newCourseKey("").length)),
  );
  const takenNames = new Map(termCourses.map((course) => [course.nameKey, course.name]));
  for (const key of toCreate) {
    const existing = takenNames.get(key);
    if (existing)
      throw new Refused(
        invalid(errors, `O semestre já tem a disciplina "${existing}". Em "É uma que você já tem?", escolha "Ligar a ${existing}".`),
      );
  }
  if (Object.keys(errors).length > 0) throw new Refused(invalid(errors));

  const created = new Map<string, string>();
  for (const key of toCreate) {
    const course = proposed.get(key)!;
    const row = tx
      .insert(courses)
      .values({ termId: term.id, ...nameFields(course.name), professor: course.professor })
      .returning()
      .get();
    created.set(newCourseKey(key), row.id);
  }
  inputs.forEach((input, index) => {
    const key = keys[index]!;
    insertSlotIn(tx, { id: created.get(key) ?? key, termId: term.id }, input, material.id);
  });
  syncTermLessonsIn(tx, term.id);
  return { ok: true, flow: job.flow, termId: term.id, courseId: null, count: inputs.length, updated: 0, workloadSaved: false, courseDataSaved: false, ruleSaved: false };
}

// "Descartar leitura": nothing is saved, the file stays.
export function discardReading(db: Db, userId: string, jobId: string) {
  const found = findUserReading(db, userId, jobId);
  if (!found) return { ok: false as const, reason: "not_found" as const };
  return db.transaction(
    (tx) =>
      closeReadingIn(tx, found.job.id, "awaiting_review", "discarded")
        ? { ok: true as const, material: found.material }
        : { ok: false as const, reason: "not_awaiting" as const },
    { behavior: "immediate" },
  );
}

// "Dispensar" a failed reading (stage 2, step 10): it becomes "discarded",
// so the list stops showing "Falhou". Nothing is saved; the file stays.
// Only a failed reading of the user's own term.
export function dismissFailedReading(db: Db, userId: string, jobId: string) {
  const found = findUserReading(db, userId, jobId);
  if (!found) return { ok: false as const, reason: "not_found" as const };
  return db.transaction(
    (tx) =>
      closeReadingIn(tx, found.job.id, "failed", "discarded")
        ? { ok: true as const, material: found.material }
        : { ok: false as const, reason: "not_failed" as const },
    { behavior: "immediate" },
  );
}

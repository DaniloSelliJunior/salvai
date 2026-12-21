import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { closeReadingIn, findUserReading } from "../db/ai-jobs";
import { insertAssessmentIn, insertSlotIn } from "../db/calendar";
import { syncTermLessonsIn } from "../db/lessons";
import type { Db } from "../db/open";
import { assessments, courses, scheduleSlots } from "../db/schema";
import { nameFields, nameKey } from "../domain/name-key";
import { CREATE_COURSE, readingDraft, slotCourseKey } from "../domain/reading-review";
import { conflictFlags, newCourseKey, slotTimesOf } from "../domain/schedule-draft";
import { type AssessmentInput, type SlotInput, assessmentSchema, slotSchema, workloadHoursText } from "../domain/schemas";

// Confirms the review of an AI reading (AGENTS.md, stage 2, step 10). The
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
  | { ok: true; flow: "schedule" | "syllabus"; termId: string; courseId: string | null; count: number }
  | ConfirmFailure;

const syllabusPayload = z.object({
  courseId: z.string(),
  workload: z.string().default(""),
  items: z
    .array(
      z.object({
        name: z.string(),
        kind: z.string(),
        date: z.string(),
        weight: z.string(),
        page: z.number().int().min(1).nullable(),
      }),
    )
    .min(1)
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

  const errors: Record<number, string> = {};
  const inputs: AssessmentInput[] = [];
  const schema = assessmentSchema(term);
  items.forEach((item, index) => {
    const result = schema.safeParse({ name: item.name, kind: item.kind, date: item.date, weight: item.weight });
    if (result.success) inputs[index] = result.data;
    else errors[index] = firstIssue(result.error);
  });

  const taken = new Set(
    tx
      .select({ nameKey: assessments.nameKey })
      .from(assessments)
      .where(eq(assessments.courseId, course.id))
      .all()
      .map((row) => row.nameKey),
  );
  const seen = new Map<string, number>();
  inputs.forEach((input, index) => {
    if (!input) return;
    const key = nameKey(input.name);
    if (taken.has(key)) errors[index] ??= `A disciplina já tem uma avaliação chamada "${input.name}".`;
    else if (seen.has(key)) errors[index] ??= `Há outra avaliação chamada "${input.name}" nesta leitura.`;
    seen.set(key, index);
  });
  if (Object.keys(errors).length > 0) throw new Refused(invalid(errors));

  inputs.forEach((input, index) =>
    insertAssessmentIn(tx, course, input, { materialId: material.id, page: items[index].page }),
  );
  saveWorkload(tx, course.id, workload.data);
  return { ok: true, flow: job.flow, termId: term.id, courseId: course.id, count: inputs.length };
}

// The workload the student saw (and could correct) in the review. Only fills
// an empty field: what the student typed before, or an earlier plan set,
// stays, and the screen says so.
function saveWorkload(tx: Tx, courseId: string, hours: number | null) {
  if (hours === null) return;
  tx.update(courses)
    .set({ workloadHours: hours })
    .where(and(eq(courses.id, courseId), isNull(courses.workloadHours)))
    .run();
}

function confirmSchedule(tx: Tx, { job, material, term }: Found, payload: unknown): ConfirmResult {
  const parsed = schedulePayload.safeParse(payload);
  if (!parsed.success) throw new Refused(BAD_PAYLOAD);
  const { links, items } = parsed.data;

  // The proposed new courses (names, professors) come from the draft saved
  // by the processor, never from the browser.
  const draft = readingDraft("schedule", job.draft);
  if (!draft)
    throw new Refused(invalid({}, "Esta leitura não pode mais ser revisada. Descarte e leia de novo."));
  const proposed = new Map(draft.newCourses.map((course) => [course.nameKey, course]));

  const termCourses = tx.select().from(courses).where(eq(courses.termId, term.id)).all();
  const courseIds = new Set(termCourses.map((course) => course.id));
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
  return { ok: true, flow: job.flow, termId: term.id, courseId: null, count: inputs.length };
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

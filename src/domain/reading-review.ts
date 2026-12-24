import { isRealDate } from "./calendar-date";
import { DRAFT_SCHEMA_VERSION, type DraftFlag, type DraftFlagCode, percentText } from "./draft-flag";
import type { TermPeriod } from "./generate-lessons";
import { nameKey } from "./name-key";
import {
  type ScheduleDraft,
  conflictFlags,
  newCourseKey,
  readSlotTimes,
  slotTimesOf,
} from "./schedule-draft";
import { type AssessmentKind, workloadHoursText } from "./schemas";
import type { SlotTimes } from "./slot-conflict";
import { type SyllabusDraft, readAssessment, weightsSumFlag } from "./syllabus-draft";
import { parseWeightText } from "./transcribed-values";

// The review screen of an AI reading (docs/especificacao.md, section 7.3.3), as pure
// rules: the state of each item while the student checks it, the [!] marks
// recomputed after every change (with the same functions as the draft, step
// 6), what blocks "Confirmar" and what is sent to the server. The server
// checks everything again (src/services/confirm-reading.ts).

// The draft saved by the processor, if it is of this version of the code and
// of the flow of the reading; otherwise null (the screen says it cannot be
// reviewed, and the student discards and reads again).
export function readingDraft(flow: "syllabus", draft: unknown): SyllabusDraft | null;
export function readingDraft(flow: "schedule", draft: unknown): ScheduleDraft | null;
export function readingDraft(flow: "syllabus" | "schedule", draft: unknown): SyllabusDraft | ScheduleDraft | null;
export function readingDraft(flow: "syllabus" | "schedule", draft: unknown): SyllabusDraft | ScheduleDraft | null {
  if (typeof draft !== "object" || draft === null) return null;
  const { schemaVersion, flow: draftFlow } = draft as { schemaVersion?: unknown; flow?: unknown };
  if (schemaVersion !== DRAFT_SCHEMA_VERSION || draftFlow !== flow) return null;
  return draft as SyllabusDraft | ScheduleDraft;
}

// A course linked by the draft may have been deleted while the reading waited
// for review. The plan is then left without a course (the student chooses
// one), and a slot of the schedule proposes the course again, as new.
export function withoutMissingCourses<T extends SyllabusDraft | ScheduleDraft>(draft: T, courseIds: ReadonlySet<string>): T;
export function withoutMissingCourses(
  draft: SyllabusDraft | ScheduleDraft,
  courseIds: ReadonlySet<string>,
): SyllabusDraft | ScheduleDraft {
  const missing = (courseId: string | null) => courseId !== null && !courseIds.has(courseId);
  if (draft.flow === "syllabus") return missing(draft.courseId) ? { ...draft, courseId: null, courseFlags: [] } : draft;
  if (!draft.slots.some((slot) => missing(slot.courseId))) return draft;
  const newCourses = new Map(draft.newCourses.map((course) => [course.nameKey, course]));
  const slots = draft.slots.map((slot) => {
    if (!missing(slot.courseId)) return slot;
    const key = nameKey(slot.courseName);
    const known = newCourses.get(key);
    newCourses.set(key, { name: known?.name ?? slot.courseName, nameKey: key, professor: known?.professor ?? slot.professor });
    return { ...slot, courseId: null };
  });
  return { ...draft, slots, newCourses: [...newCourses.values()] };
}

// A [!] the student may accept as it is ("Está certo assim"), decided with
// the author: only "sem data", "sem peso" and "peso não reconhecido", saved
// empty (an assessment without a date has no event). Every other mark blocks
// until the item is corrected, left out or discarded: a date outside the
// term or not recognized (clearing it in the form turns it into "sem data"),
// an invalid weight, a kind not given, a name repeated in the reading.
const ACCEPTABLE: ReadonlySet<DraftFlagCode> = new Set<DraftFlagCode>([
  "date_missing",
  "weight_missing",
  "weight_unrecognized",
]);

export type ReviewFlag = DraftFlag & { acceptable: boolean };

const reviewFlag = (flag: DraftFlag): ReviewFlag => ({ ...flag, acceptable: ACCEPTABLE.has(flag.code) });

// The state of an item, common to both flows.
// - included: the "incluir" box; an item left out stays in the list, dimmed.
// - accepted: "Está certo assim" (or a saved correction) on optional marks.
type ItemState = { key: string; included: boolean; accepted: boolean };

export type ItemStatus = {
  flags: ReviewFlag[];
  // Every mark can be accepted: "Está certo assim" is offered.
  acceptable: boolean;
  // Still needs the student: included, with a mark not accepted or blocking.
  pending: boolean;
};

function statusOf(item: ItemState, flags: DraftFlag[]): ItemStatus {
  const review = flags.map(reviewFlag);
  const acceptable = review.length > 0 && review.every((flag) => flag.acceptable);
  const pending = item.included && review.length > 0 && !(acceptable && item.accepted);
  return { flags: review, acceptable, pending };
}

// ---- Syllabus (assessments) ----

// The student's choice in a conflict with an assessment the course already
// has, for the whole item: keep what is there or use what the plan says.
// null = not chosen yet (nothing is preselected).
export type Resolution = "keep" | "plan";

export type SyllabusReviewItem = ItemState & {
  resolution: Resolution | null;
  name: string;
  kind: AssessmentKind | null; // null = the AI did not say ([!], saved as exam)
  dateText: string | null; // as read, or the ISO date of a correction
  weightText: string | null; // as read, or "30%" from a correction
  page: number | null;
};

export function syllabusReviewItems(draft: SyllabusDraft): SyllabusReviewItem[] {
  return draft.assessments.map((item, index) => ({
    key: `a${index}`,
    included: true,
    accepted: false,
    resolution: null,
    name: item.name,
    kind: item.flags.some((flag) => flag.code === "kind_missing") ? null : item.kind,
    dateText: item.dateText,
    weightText: item.weightText,
    page: item.page,
  }));
}

// ---- An assessment the course already has (same name_key) ----

export type ExistingAssessment = {
  id: string;
  name: string;
  kind: AssessmentKind;
  date: string | null;
  weight: number | null;
  hasGrade: boolean;
  role: "regular" | "substitute" | "complementary"; // in the saved rule
};

export type AssessmentChange = { kind: "fill" | "differs" } & (
  | { field: "date"; from: string | null; to: string }
  | { field: "weight"; from: number | null; to: number }
  | { field: "kind"; from: AssessmentKind; to: AssessmentKind }
);

export type AssessmentMatch =
  | { type: "new" }
  | { type: "same"; existingId: string }
  | {
      type: "fill" | "conflict";
      existingId: string;
      changes: AssessmentChange[];
      // The assessment has a grade and its weight will change (or may, while
      // the student has not chosen).
      weightChangesGrade: boolean;
    };

// The weight travels as a percentage with two decimals (percentText), so a
// finer difference is not a difference.
const sameWeight = (a: number, b: number) => Math.round(a * 10_000) === Math.round(b * 10_000);

// Compares what the plan brings with what the course has. A field the plan
// does not bring is ignored: what is there stays. The name is never compared
// nor changed: it is the link. The screen and the server use this same
// function (src/services/confirm-reading.ts).
export function matchAssessment(
  read: { date: string | null; weight: number | null; kind: AssessmentKind | null },
  existing: ExistingAssessment | undefined,
  resolution: Resolution | null,
): AssessmentMatch {
  if (!existing) return { type: "new" };
  const changes: AssessmentChange[] = [];
  if (read.date !== null && read.date !== existing.date)
    changes.push({ field: "date", from: existing.date, to: read.date, kind: existing.date === null ? "fill" : "differs" });
  if (read.weight !== null && (existing.weight === null || !sameWeight(read.weight, existing.weight)))
    changes.push({ field: "weight", from: existing.weight, to: read.weight, kind: existing.weight === null ? "fill" : "differs" });
  if (read.kind !== null && read.kind !== existing.kind)
    changes.push({ field: "kind", from: existing.kind, to: read.kind, kind: "differs" });
  if (changes.length === 0) return { type: "same", existingId: existing.id };
  return {
    type: changes.some((change) => change.kind === "differs") ? "conflict" : "fill",
    existingId: existing.id,
    changes,
    weightChangesGrade: existing.hasGrade && appliedChanges(changes, resolution ?? "plan").some((change) => change.field === "weight"),
  };
}

// What is written: empty fields are always filled; a different value only
// when the student chose the plan.
export function appliedChanges(changes: AssessmentChange[], resolution: Resolution | null): AssessmentChange[] {
  return changes.filter((change) => change.kind === "fill" || resolution === "plan");
}

// Marks that only say "this would be saved empty". Linked to an existing
// assessment nothing is saved empty, so they say nothing.
const EMPTY_MARKS: ReadonlySet<DraftFlagCode> = new Set<DraftFlagCode>(["date_missing", "weight_missing"]);
// In a rule that will be saved, the part weighs and not the assessment.
const RULE_MARKS: ReadonlySet<DraftFlagCode> = new Set<DraftFlagCode>(["weight_missing", "weight_unrecognized"]);

export type ReviewedAssessment = SyllabusReviewItem &
  ItemStatus & { date: string | null; weight: number | null; savedKind: AssessmentKind; match: AssessmentMatch };

export type SyllabusReview = {
  items: ReviewedAssessment[];
  pendingCount: number;
  includedCount: number; // what is sent: included and not equal to the course's
  // Every item of the list, by what it is for the course.
  totals: { existing: number; same: number; new: number };
  weightsWarning: string | null; // not blocking
  courseMissing: boolean;
  canConfirm: boolean;
};

// Included and with something to do: an item equal to the course's is never
// sent. The same list, in the same order, as syllabusConfirmation().
export const itemsToConfirm = (items: ReviewedAssessment[]) =>
  items.filter((item) => item.included && item.match.type !== "same");

// Another course has other assessments: the choices made do not carry over.
export const clearResolutions = (items: SyllabusReviewItem[]): SyllabusReviewItem[] =>
  items.map((item) => ({ ...item, resolution: null }));

// `existing`: the assessments of the chosen course. An item with the name of
// one of them updates it, only in what the student confirms (docs/especificacao.md,
// section 7.3). `savesCourseData`: this confirmation would save the workload,
// the professor or the minimum attendance; alone, already something to confirm.
// `rule`: the grading rule goes with it (reading-rule.ts), with the items it
// covers; also something to confirm.
export function reviewSyllabus(
  items: SyllabusReviewItem[],
  context: { term: TermPeriod; courseId: string | null; existing: ExistingAssessment[]; savesCourseData: boolean; rule?: { covered: ReadonlySet<string> } | null },
): SyllabusReview {
  const byName = new Map(context.existing.map((assessment) => [nameKey(assessment.name), assessment]));
  const included = items.filter((item) => item.included);
  const counts = new Map<string, number>();
  for (const item of included) counts.set(nameKey(item.name), (counts.get(nameKey(item.name)) ?? 0) + 1);

  const reviewed = items.map((item): ReviewedAssessment => {
    const read = readAssessment(item, context.term);
    const key = nameKey(item.name);
    const match = matchAssessment({ ...read, kind: item.kind }, byName.get(key), item.resolution);
    const byRule = context.rule?.covered.has(item.key) ?? false;
    const flags = read.flags.filter(
      ({ code }) => !(match.type !== "new" && EMPTY_MARKS.has(code)) && !(byRule && RULE_MARKS.has(code)),
    );
    if (item.included && (counts.get(key) ?? 0) > 1)
      flags.push({ code: "duplicate_name", message: `Há outra avaliação chamada "${item.name}" nesta leitura.` });
    const status = statusOf(item, flags);
    const undecided = item.included && match.type === "conflict" && item.resolution === null;
    return {
      ...item,
      ...status,
      pending: status.pending || undecided,
      date: read.date,
      weight: read.weight,
      savedKind: read.kind,
      match,
    };
  });

  const pendingCount = reviewed.filter((item) => item.pending).length;
  const includedCount = itemsToConfirm(reviewed).length;
  const ofType = (...types: AssessmentMatch["type"][]) => reviewed.filter((item) => types.includes(item.match.type)).length;
  const courseMissing = context.courseId === null;
  const sum = weightsSumFlag(reviewed.filter((item) => item.included));
  return {
    items: reviewed,
    pendingCount,
    includedCount,
    totals: { existing: ofType("fill", "conflict"), same: ofType("same"), new: ofType("new") },
    weightsWarning: context.rule ? null : (sum?.message ?? null), // the rule has its own weights
    courseMissing,
    canConfirm: pendingCount === 0 && !courseMissing && (includedCount > 0 || context.savesCourseData || Boolean(context.rule)),
  };
}

// The correction form: name, kind, the date from DateField (ISO or empty)
// and the weight typed in % (empty or a number). Each value goes back
// through readAssessment(), so the marks follow the same rule as the draft.
// Saving counts as checking the item: the optional marks left (no date, no
// weight) are accepted; the blocking ones stay. A choice made in a conflict
// was about the old values, so it is asked again.
export type AssessmentCorrection = { name: string; kind: AssessmentKind; date: string; weight: string };

export function correctAssessment(item: SyllabusReviewItem, correction: AssessmentCorrection): SyllabusReviewItem {
  return {
    ...item,
    name: correction.name.trim(),
    kind: correction.kind,
    dateText: correction.date.trim() || null,
    weightText: correction.weight.trim() ? `${correction.weight.trim()}%` : null,
    accepted: true,
    resolution: null,
  };
}

// What the correction form refuses before saving, field by field, so a typo
// never turns into "sem peso" accepted in silence. Empty fields are allowed.
export function assessmentCorrectionErrors(correction: AssessmentCorrection): Partial<Record<keyof AssessmentCorrection, string>> {
  const errors: Partial<Record<keyof AssessmentCorrection, string>> = {};
  if (!correction.name.trim()) errors.name = "Informe o nome da avaliação.";
  else if (correction.name.trim().length > 80) errors.name = "O nome pode ter até 80 caracteres.";
  const date = correction.date.trim();
  if (date && !isRealDate(date)) errors.date = "Informe uma data válida (dd/mm/aaaa).";
  const weight = correction.weight.trim();
  // Typed in %, read by the same rule as the plan ("30" -> "30%").
  if (weight && (!/^\d+([.,]\d+)?$/.test(weight) || parseWeightText(`${weight}%`).kind !== "weight"))
    errors.weight = "Informe o peso em %, maior que 0 e até 100 (ex.: 30).";
  return errors;
}

// The form fields of an item, filled with what was read: the date as ISO
// (DateField shows dd/mm/aaaa) and the weight in %.
export function assessmentFormValues(item: ReviewedAssessment): AssessmentCorrection {
  return {
    name: item.name,
    kind: item.savedKind,
    date: item.date ?? "",
    weight: item.weight === null ? "" : percentText(item.weight),
  };
}

// ---- Workload of the course, read from the plan (stage 3) ----

// `value` is the text of the field, already filled with the hours read.
export type WorkloadReviewState = { text: string | null; page: number | null; flags: DraftFlag[]; value: string; accepted: boolean };

export function workloadReviewState(draft: SyllabusDraft): WorkloadReviewState {
  const workload = draft.workload;
  return {
    text: workload?.text ?? null,
    page: workload?.page ?? null,
    flags: workload?.flags ?? [],
    value: workload?.hours ? String(workload.hours) : "",
    accepted: false,
  };
}

export type ReviewedWorkload = {
  flags: DraftFlag[]; // still about the field: gone once hours are typed
  error: string | null; // typed something that is not whole hours
  pending: boolean; // blocks "Confirmar"
  // The course already has a workload: it stays, whatever the plan says.
  kept: { hours: number; differs: boolean } | null;
  // Whole hours typed or read, in a course without a workload.
  toSave: number | null;
};

export function reviewWorkload(state: WorkloadReviewState, courseHours: number | null): ReviewedWorkload {
  const typed = workloadHoursText.safeParse(state.value);
  const hours = typed.success ? typed.data : null;
  // Nothing of the plan is saved in this case, so nothing here blocks.
  if (courseHours !== null) {
    const differs = hours === null ? state.flags.length > 0 : hours !== courseHours;
    return { flags: [], error: null, pending: false, kept: { hours: courseHours, differs }, toSave: null };
  }
  const flags = hours === null ? state.flags : [];
  const error = typed.success ? null : (typed.error.issues[0]?.message ?? "Valor inválido.");
  return { flags, error, pending: error !== null || (flags.length > 0 && !state.accepted), kept: null, toSave: hours };
}

export type SyllabusConfirmation = {
  courseId: string;
  workload: string; // whole hours or "" (saved only if the course has none)
  items: {
    name: string;
    kind: AssessmentKind;
    date: string;
    weight: string;
    page: number | null;
    resolution: Resolution | null; // only matters in a conflict
  }[];
};

// Only the items to confirm, in the format of the manual entry (assessmentSchema):
// ISO date or "", weight in % or "".
export function syllabusConfirmation(review: SyllabusReview, courseId: string, workload: string): SyllabusConfirmation {
  return {
    courseId,
    workload: workload.trim(),
    items: itemsToConfirm(review.items).map((item) => ({
      name: item.name,
      kind: item.savedKind,
      date: item.date ?? "",
      weight: item.weight === null ? "" : percentText(item.weight),
      page: item.page,
      resolution: item.resolution,
    })),
  };
}

// ---- Schedule (weekly slots) ----

export type ScheduleReviewItem = ItemState & {
  courseName: string;
  courseId: string | null; // an existing course, linked by name_key
  newCourse: string | null; // name_key of a proposed new course
  weekday: number | null;
  startText: string | null;
  endText: string | null;
  location: string | null;
  page: number | null;
};

// For each proposed new course (by name_key): "new" creates it; a course id
// links its slots to that existing course instead.
export type CourseLinks = Record<string, string>;
export const CREATE_COURSE = "new";

export function scheduleReviewItems(draft: ScheduleDraft): ScheduleReviewItem[] {
  return draft.slots.map((slot, index) => ({
    key: `s${index}`,
    included: true,
    accepted: false,
    courseName: slot.courseName,
    courseId: slot.courseId,
    newCourse: slot.courseId ? null : nameKey(slot.courseName),
    weekday: slot.weekday,
    startText: slot.startText,
    endText: slot.endText,
    location: slot.location,
    page: slot.page,
  }));
}

export const initialCourseLinks = (draft: ScheduleDraft): CourseLinks =>
  Object.fromEntries(draft.newCourses.map((course) => [course.nameKey, CREATE_COURSE]));

export type ReviewedSlot = ScheduleReviewItem &
  ItemStatus & {
    startTime: string | null;
    endTime: string | null;
    // The course the slot is saved in: an existing id, or newCourseKey(key).
    courseKey: string;
  };

export type ScheduleReview = {
  items: ReviewedSlot[];
  pendingCount: number;
  includedCount: number;
  canConfirm: boolean;
};

// The course a slot ends up in, after the "É uma que você já tem?" choice.
export function slotCourseKey(item: Pick<ScheduleReviewItem, "courseId" | "newCourse">, links: CourseLinks): string {
  if (item.courseId) return item.courseId;
  const key = item.newCourse ?? "";
  const link = links[key] ?? CREATE_COURSE;
  return link === CREATE_COURSE ? newCourseKey(key) : link;
}

// Every schedule mark blocks: a slot without day or time, with an end not
// after the start, or in conflict (with another included slot of this
// reading or with a slot already saved) cannot be saved. Items left out do
// not take part in conflicts.
export function reviewSchedule(
  items: ScheduleReviewItem[],
  links: CourseLinks,
  context: { term: TermPeriod; existingSlots: SlotTimes[] },
): ScheduleReview {
  const read = items.map((item) => {
    const courseKey = slotCourseKey(item, links);
    return { courseKey, ...readSlotTimes(item) };
  });
  const times = read.map((slot, index) => (items[index].included ? slotTimesOf({ ...slot, weekday: items[index].weekday }) : null));
  const conflicts = conflictFlags(times, context.existingSlots, context.term);

  const reviewed = items.map((item, index): ReviewedSlot => {
    const { courseKey, startTime, endTime, flags } = read[index];
    return { ...item, ...statusOf(item, [...flags, ...conflicts[index]]), startTime, endTime, courseKey };
  });
  const pendingCount = reviewed.filter((item) => item.pending).length;
  const includedCount = reviewed.filter((item) => item.included).length;
  return { items: reviewed, pendingCount, includedCount, canConfirm: pendingCount === 0 && includedCount > 0 };
}

export type SlotCorrection = { weekday: string; startTime: string; endTime: string; location: string };

export function correctSlot(item: ScheduleReviewItem, correction: SlotCorrection): ScheduleReviewItem {
  const weekday = Number(correction.weekday);
  return {
    ...item,
    weekday: Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : null,
    startText: correction.startTime.trim() || null,
    endText: correction.endTime.trim() || null,
    location: correction.location.trim() || null,
  };
}

export function slotFormValues(item: ReviewedSlot): SlotCorrection {
  return {
    weekday: item.weekday === null ? "" : String(item.weekday),
    startTime: item.startTime ?? item.startText ?? "",
    endTime: item.endTime ?? item.endText ?? "",
    location: item.location ?? "",
  };
}

export type ScheduleConfirmation = {
  links: CourseLinks;
  items: {
    courseId: string | null;
    newCourse: string | null;
    weekday: number;
    startTime: string;
    endTime: string;
    location: string;
  }[];
};

export function scheduleConfirmation(review: ScheduleReview, links: CourseLinks): ScheduleConfirmation {
  return {
    links,
    items: review.items
      .filter((item) => item.included)
      .map((item) => ({
        courseId: item.courseId,
        newCourse: item.newCourse,
        weekday: item.weekday ?? 0,
        startTime: item.startTime ?? "",
        endTime: item.endTime ?? "",
        location: item.location ?? "",
      })),
  };
}

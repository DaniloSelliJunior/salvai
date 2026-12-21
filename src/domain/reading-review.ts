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

// The review screen of an AI reading (AGENTS.md, stage 2, step 10), as pure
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

// A [!] the student may accept as it is ("Está certo assim"), decided with
// the author: only "sem data", "sem peso" and "peso não reconhecido", saved
// empty (an assessment without a date has no event). Every other mark blocks
// until the item is corrected, left out or discarded: a date outside the
// term or not recognized (clearing it in the form turns it into "sem data"),
// an invalid weight, a kind not given, a repeated or taken name.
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

export type SyllabusReviewItem = ItemState & {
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
    name: item.name,
    kind: item.flags.some((flag) => flag.code === "kind_missing") ? null : item.kind,
    dateText: item.dateText,
    weightText: item.weightText,
    page: item.page,
  }));
}

export type ReviewedAssessment = SyllabusReviewItem &
  ItemStatus & { date: string | null; weight: number | null; savedKind: AssessmentKind };

export type SyllabusReview = {
  items: ReviewedAssessment[];
  pendingCount: number;
  includedCount: number;
  weightsWarning: string | null; // not blocking
  courseMissing: boolean;
  canConfirm: boolean;
};

// `takenNames`: name_keys of the assessments the chosen course already has;
// the database would refuse them (AGENTS.md: a name already used is a
// blocking [!], decided with the author).
export function reviewSyllabus(
  items: SyllabusReviewItem[],
  context: { term: TermPeriod; courseId: string | null; takenNames: string[] },
): SyllabusReview {
  const taken = new Set(context.takenNames);
  const included = items.filter((item) => item.included);
  const counts = new Map<string, number>();
  for (const item of included) counts.set(nameKey(item.name), (counts.get(nameKey(item.name)) ?? 0) + 1);

  const reviewed = items.map((item): ReviewedAssessment => {
    const read = readAssessment(item, context.term);
    const flags: DraftFlag[] = [...read.flags];
    const key = nameKey(item.name);
    if (item.included && (counts.get(key) ?? 0) > 1)
      flags.push({ code: "duplicate_name", message: `Há outra avaliação chamada "${item.name}" nesta leitura.` });
    if (taken.has(key))
      flags.push({ code: "name_taken", message: `A disciplina já tem uma avaliação chamada "${item.name}".` });
    return { ...item, ...statusOf(item, flags), date: read.date, weight: read.weight, savedKind: read.kind };
  });

  const pendingCount = reviewed.filter((item) => item.pending).length;
  const courseMissing = context.courseId === null;
  const sum = weightsSumFlag(reviewed.filter((item) => item.included));
  return {
    items: reviewed,
    pendingCount,
    includedCount: included.length,
    weightsWarning: sum?.message ?? null,
    courseMissing,
    canConfirm: pendingCount === 0 && !courseMissing && included.length > 0,
  };
}

// The correction form: name, kind, the date from DateField (ISO or empty)
// and the weight typed in % (empty or a number). Each value goes back
// through readAssessment(), so the marks follow the same rule as the draft.
// Saving counts as checking the item: the optional marks left (no date, no
// weight) are accepted; the blocking ones stay.
export type AssessmentCorrection = { name: string; kind: AssessmentKind; date: string; weight: string };

export function correctAssessment(item: SyllabusReviewItem, correction: AssessmentCorrection): SyllabusReviewItem {
  return {
    ...item,
    name: correction.name.trim(),
    kind: correction.kind,
    dateText: correction.date.trim() || null,
    weightText: correction.weight.trim() ? `${correction.weight.trim()}%` : null,
    accepted: true,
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
};

export function reviewWorkload(state: WorkloadReviewState, courseHours: number | null): ReviewedWorkload {
  const typed = workloadHoursText.safeParse(state.value);
  const hours = typed.success ? typed.data : null;
  // Nothing of the plan is saved in this case, so nothing here blocks.
  if (courseHours !== null) {
    const differs = hours === null ? state.flags.length > 0 : hours !== courseHours;
    return { flags: [], error: null, pending: false, kept: { hours: courseHours, differs } };
  }
  const flags = hours === null ? state.flags : [];
  const error = typed.success ? null : (typed.error.issues[0]?.message ?? "Valor inválido.");
  return { flags, error, pending: error !== null || (flags.length > 0 && !state.accepted), kept: null };
}

export type SyllabusConfirmation = {
  courseId: string;
  workload: string; // whole hours or "" (saved only if the course has none)
  items: { name: string; kind: AssessmentKind; date: string; weight: string; page: number | null }[];
};

// Only the included items, in the format of the manual entry (assessmentSchema):
// ISO date or "", weight in % or "".
export function syllabusConfirmation(review: SyllabusReview, courseId: string, workload: string): SyllabusConfirmation {
  return {
    courseId,
    workload: workload.trim(),
    items: review.items
      .filter((item) => item.included)
      .map((item) => ({
        name: item.name,
        kind: item.savedKind,
        date: item.date ?? "",
        weight: item.weight === null ? "" : percentText(item.weight),
        page: item.page,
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

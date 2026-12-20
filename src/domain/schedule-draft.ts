import type { ScheduleResponse } from "@/ai/schedule";
import { DRAFT_SCHEMA_VERSION, type DraftFlag } from "./draft-flag";
import type { TermPeriod } from "./generate-lessons";
import { nameKey } from "./name-key";
import { type SlotTimes, describeSlot, slotsConflict } from "./slot-conflict";
import { parseTimeText } from "./transcribed-values";

// "Ler horário" draft: the AI answer turned into slots the review screen
// (stage 2, step 10) shows, with [!] set by the code.

export type ScheduleDraftSlot = {
  courseName: string; // as read
  courseId: string | null; // linked by name_key; null = new course proposed
  weekday: number | null;
  startTime: string | null; // "HH:MM" when recognized
  endTime: string | null;
  startText: string | null; // as read, shown next to a [!]
  endText: string | null;
  location: string | null;
  professor: string | null;
  page: number | null;
  flags: DraftFlag[];
};

// A course the term does not have yet. On the review screen it can be
// confirmed as new or linked to an existing course (step 10).
export type ProposedCourse = { name: string; nameKey: string; professor: string | null };

export type ScheduleDraft = {
  schemaVersion: typeof DRAFT_SCHEMA_VERSION;
  flow: "schedule";
  response: ScheduleResponse;
  slots: ScheduleDraftSlot[];
  newCourses: ProposedCourse[];
};

export type ScheduleDraftContext = {
  term: TermPeriod;
  courses: { id: string; name: string }[];
  existingSlots: SlotTimes[]; // the slots already saved in the term
};

export function buildScheduleDraft(response: ScheduleResponse, context: ScheduleDraftContext): ScheduleDraft {
  const courseByKey = new Map(context.courses.map((course) => [nameKey(course.name), course.id]));
  const newCourses = new Map<string, ProposedCourse>();

  const slots = response.slots.map((read): ScheduleDraftSlot => {
    const key = nameKey(read.courseName);
    const courseId = courseByKey.get(key) ?? null;
    if (courseId === null) {
      const known = newCourses.get(key);
      if (!known) newCourses.set(key, { name: read.courseName, nameKey: key, professor: read.professor });
      else if (!known.professor && read.professor) known.professor = read.professor;
    }

    const { startTime, endTime, flags } = readSlotTimes({
      weekday: read.weekday,
      startText: read.startTime,
      endText: read.endTime,
    });

    return {
      courseName: read.courseName,
      courseId,
      weekday: read.weekday,
      startTime,
      endTime,
      startText: read.startTime,
      endText: read.endTime,
      location: read.location,
      professor: read.professor,
      page: read.page,
      flags,
    };
  });

  markConflicts(slots, context);
  return { schemaVersion: DRAFT_SCHEMA_VERSION, flow: "schedule", response, slots, newCourses: [...newCourses.values()] };
}

// The day and times of one slot as read, with their [!]: missing field, time
// not recognized, end not after start. Also used by the review screen after
// a correction (stage 2, step 10).
export function readSlotTimes(read: { weekday: number | null; startText: string | null; endText: string | null }) {
  const flags: DraftFlag[] = [];
  const missing = [
    read.weekday === null && "dia da semana",
    read.startText === null && "hora de início",
    read.endText === null && "hora de fim",
  ].filter(Boolean);
  if (missing.length > 0) flags.push({ code: "missing_field", message: `A IA não leu: ${missing.join(", ")}.` });

  const startTime = read.startText === null ? null : parseTimeText(read.startText);
  const endTime = read.endText === null ? null : parseTimeText(read.endText);
  if (read.startText !== null && startTime === null)
    flags.push({ code: "invalid_time", message: `Hora de início não reconhecida: "${read.startText}".` });
  if (read.endText !== null && endTime === null)
    flags.push({ code: "invalid_time", message: `Hora de fim não reconhecida: "${read.endText}".` });
  if (startTime && endTime && endTime <= startTime)
    flags.push({ code: "invalid_time", message: `O fim (${endTime}) não vem depois do início (${startTime}).` });
  return { startTime, endTime, flags };
}

// The times a slot can be compared by, or null while a field is missing or
// invalid (such a slot already has its own [!]).
export function slotTimesOf(slot: {
  courseKey: string;
  weekday: number | null;
  startTime: string | null;
  endTime: string | null;
}): SlotTimes | null {
  if (slot.weekday === null || !slot.startTime || !slot.endTime || slot.endTime <= slot.startTime) return null;
  return {
    courseId: slot.courseKey,
    weekday: slot.weekday,
    startTime: slot.startTime,
    endTime: slot.endTime,
    validFrom: null,
    validUntil: null,
  };
}

// Same rule as manual entry (section 8). A slot read from the file has no
// validity (the whole term). `times[i]` is null for a slot that cannot be
// compared. Returns the conflict [!] of each slot: with another slot read
// (numbered from 1, as the screen lists them) or with one already saved.
export function conflictFlags(times: (SlotTimes | null)[], existingSlots: SlotTimes[], term: TermPeriod): DraftFlag[][] {
  return times.map((candidate, index) => {
    const flags: DraftFlag[] = [];
    if (!candidate) return flags;
    times.forEach((other, otherIndex) => {
      if (!other || otherIndex === index || !slotsConflict(candidate, other, term)) return;
      flags.push({
        code: "conflict",
        message: `Conflita com outro horário lido neste arquivo (item ${otherIndex + 1}): ${describeSlot(other)}.`,
      });
    });
    for (const existing of existingSlots) {
      if (!slotsConflict(candidate, existing, term)) continue;
      flags.push({ code: "conflict", message: `Conflita com um horário já cadastrado: ${describeSlot(existing)}.` });
    }
    return flags;
  });
}

// New courses are compared by name_key, so two readings of the same new
// course also conflict.
function markConflicts(slots: ScheduleDraftSlot[], context: ScheduleDraftContext) {
  const times = slots.map((slot) =>
    slotTimesOf({ ...slot, courseKey: slot.courseId ?? newCourseKey(nameKey(slot.courseName)) }),
  );
  conflictFlags(times, context.existingSlots, context.term).forEach((flags, index) => slots[index].flags.push(...flags));
}

// How a proposed new course is told apart from real course ids in conflicts.
export const newCourseKey = (key: string) => `new:${key}`;

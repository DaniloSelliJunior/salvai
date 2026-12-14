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

    const flags: DraftFlag[] = [];
    const missing = [
      read.weekday === null && "dia da semana",
      read.startTime === null && "hora de início",
      read.endTime === null && "hora de fim",
    ].filter(Boolean);
    if (missing.length > 0) flags.push({ code: "missing_field", message: `A IA não leu: ${missing.join(", ")}.` });

    const startTime = read.startTime === null ? null : parseTimeText(read.startTime);
    const endTime = read.endTime === null ? null : parseTimeText(read.endTime);
    if (read.startTime !== null && startTime === null)
      flags.push({ code: "invalid_time", message: `Hora de início não reconhecida: "${read.startTime}".` });
    if (read.endTime !== null && endTime === null)
      flags.push({ code: "invalid_time", message: `Hora de fim não reconhecida: "${read.endTime}".` });
    if (startTime && endTime && endTime <= startTime)
      flags.push({ code: "invalid_time", message: `O fim (${endTime}) não vem depois do início (${startTime}).` });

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

// Same rule as manual entry (section 8). A slot read from the file has no
// validity (the whole term). New courses are compared by name_key, so two
// readings of the same new course also conflict.
function markConflicts(slots: ScheduleDraftSlot[], context: ScheduleDraftContext) {
  const times = slots.map((slot): SlotTimes | null => {
    if (slot.weekday === null || !slot.startTime || !slot.endTime || slot.endTime <= slot.startTime) return null;
    return {
      courseId: slot.courseId ?? `new:${nameKey(slot.courseName)}`,
      weekday: slot.weekday,
      startTime: slot.startTime,
      endTime: slot.endTime,
      validFrom: null,
      validUntil: null,
    };
  });

  times.forEach((candidate, index) => {
    if (!candidate) return;
    times.forEach((other, otherIndex) => {
      if (!other || otherIndex === index || !slotsConflict(candidate, other, context.term)) return;
      slots[index].flags.push({
        code: "conflict",
        message: `Conflita com outro horário lido neste arquivo (item ${otherIndex + 1}): ${describeSlot(other)}.`,
      });
    });
    for (const existing of context.existingSlots) {
      if (!slotsConflict(candidate, existing, context.term)) continue;
      slots[index].flags.push({
        code: "conflict",
        message: `Conflita com um horário já cadastrado: ${describeSlot(existing)}.`,
      });
    }
  });
}

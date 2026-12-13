"use server";

// Server Functions of the manual calendar entry (stage 2, step 4): schedule
// slots and assessments of a course, holidays of a term. Every one checks
// that the course or term belongs to the current user before touching it.

import { revalidatePath } from "next/cache";
import { NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import {
  createAssessment,
  createHoliday,
  createScheduleSlot,
  deleteAssessment,
  deleteHoliday,
  deleteScheduleSlot,
} from "@/db/calendar";
import { findUserTerm } from "@/db/materials";
import { findUserCourse } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { assessmentSchema, fieldErrors, holidaySchema, slotSchema } from "@/domain/schemas";
import { describeSlot } from "@/domain/slot-conflict";

// A missing field arrives as null; the schemas expect a string or nothing.
const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : undefined;
};

const DONE: FormState = { errors: {}, done: true };

function refresh() {
  revalidatePath("/", "layout");
}

// The course and its term, only if they belong to the current user.
async function userCourse(courseId: string) {
  if (!isUuid(courseId)) return undefined;
  const user = await getCurrentUser();
  const db = await getDb();
  const course = findUserCourse(db, user.id, courseId);
  const term = course && findUserTerm(db, user.id, course.termId);
  return course && term ? { db, course, term } : undefined;
}

async function userTerm(termId: string) {
  if (!isUuid(termId)) return undefined;
  const user = await getCurrentUser();
  const db = await getDb();
  const term = findUserTerm(db, user.id, termId);
  return term ? { db, term } : undefined;
}

// ---- Schedule slots ----

export async function createSlotAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found) return NOT_FOUND;
  const parsed = slotSchema(found.term).safeParse({
    weekday: field(form, "weekday"),
    startTime: field(form, "startTime"),
    endTime: field(form, "endTime"),
    location: field(form, "location"),
    validFrom: field(form, "validFrom"),
    validUntil: field(form, "validUntil"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = createScheduleSlot(found.db, found.course, parsed.data);
  if (!result.ok) {
    return {
      errors: {
        form: `Conflita com um horário já cadastrado nesta disciplina: ${describeSlot(result.conflict)}. Mude o dia, as horas ou a validade.`,
      },
    };
  }
  refresh();
  return DONE;
}

export async function deleteSlotAction(courseId: string, slotId: string): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(slotId) || !deleteScheduleSlot(found.db, found.course, slotId)) return NOT_FOUND;
  refresh();
  return DONE;
}

// ---- Assessments ----

export async function createAssessmentAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found) return NOT_FOUND;
  const parsed = assessmentSchema(found.term).safeParse({
    name: field(form, "name"),
    kind: field(form, "kind"),
    date: field(form, "date"),
    weight: field(form, "weight"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const result = createAssessment(found.db, found.course, parsed.data);
  if (!result.ok) return { errors: { name: "Esta disciplina já tem uma avaliação com esse nome." } };
  refresh();
  return DONE;
}

export async function deleteAssessmentAction(courseId: string, assessmentId: string): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(assessmentId) || !deleteAssessment(found.db, found.course, assessmentId)) return NOT_FOUND;
  refresh();
  return DONE;
}

// ---- Holidays ----

export async function createHolidayAction(termId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userTerm(termId);
  if (!found) return NOT_FOUND;
  const parsed = holidaySchema(found.term).safeParse({ title: field(form, "title"), date: field(form, "date") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  createHoliday(found.db, found.term.id, parsed.data);
  refresh();
  return DONE;
}

export async function deleteHolidayAction(termId: string, holidayId: string): Promise<FormState> {
  const found = await userTerm(termId);
  if (!found || !isUuid(holidayId) || !deleteHoliday(found.db, found.term.id, holidayId)) return NOT_FOUND;
  refresh();
  return DONE;
}

"use server";

// Server Functions of the manual calendar entry (stage 2, step 4): schedule
// slots and assessments of a course, holidays of a term. Every one checks
// that the course or term belongs to the current user before touching it.

import { revalidatePath } from "next/cache";
import { NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import {
  addHolidays,
  type AssessmentResult,
  createAssessment,
  createHoliday,
  createScheduleSlot,
  deleteAssessment,
  deleteHoliday,
  deleteScheduleSlot,
  replaceSlotFrom,
  type SlotResult,
  updateAssessment,
  updateHoliday,
  updateScheduleSlot,
} from "@/db/calendar";
import { type LostMarksOption, MarksWouldBeLostError } from "@/db/lost-marks";
import { findUserTerm } from "@/db/materials";
import { findUserCourse } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { brazilianHolidaysBetween } from "@/domain/br-holidays";
import type { TermPeriod } from "@/domain/generate-lessons";
import { assessmentSchema, fieldErrors, holidaySchema, parseSlotChange, slotSchema } from "@/domain/schemas";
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

// Runs a write that may erase attendance marks. Without the confirmation it
// changes nothing and answers how many would be lost; the dialog then asks,
// with the sentence in errors.form, and sends again with the confirmation.
function confirmingLostMarks(form: FormData | boolean, write: (options: LostMarksOption) => FormState): FormState {
  try {
    return write({ confirmLostMarks: form instanceof FormData ? field(form, "confirmLostMarks") === "true" : form });
  } catch (error) {
    if (!(error instanceof MarksWouldBeLostError)) throw error;
    const { lostMarks } = error;
    const what =
      lostMarks === 1 ? "a marca de presença de 1 aula" : `as marcas de presença de ${lostMarks} aulas`;
    return {
      errors: { form: `Esta mudança apagaria ${what}. Nada foi alterado.` },
      needsConfirmation: true,
      lostMarks,
    };
  }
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

function parseSlot(term: TermPeriod, form: FormData) {
  return slotSchema(term).safeParse({
    weekday: field(form, "weekday"),
    startTime: field(form, "startTime"),
    endTime: field(form, "endTime"),
    location: field(form, "location"),
    validFrom: field(form, "validFrom"),
    validUntil: field(form, "validUntil"),
  });
}

function slotOutcome(result: SlotResult): FormState {
  if (result.ok) {
    refresh();
    return DONE;
  }
  if (result.reason === "not_found") return NOT_FOUND;
  return {
    errors: {
      form: `Conflita com um horário já cadastrado nesta disciplina: ${describeSlot(result.conflict)}. Mude o dia, as horas ou a validade.`,
    },
  };
}

export async function createSlotAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found) return NOT_FOUND;
  const parsed = parseSlot(found.term, form);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  return slotOutcome(createScheduleSlot(found.db, found.course, parsed.data));
}

export async function updateSlotAction(
  courseId: string,
  slotId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(slotId)) return NOT_FOUND;
  const parsed = parseSlot(found.term, form);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  return confirmingLostMarks(form, (options) =>
    slotOutcome(updateScheduleSlot(found.db, found.course, slotId, parsed.data, options)),
  );
}

// Changes the class from a date on. The preview on the screen is not trusted:
// the form is checked again and the rule runs on what the database has now.
export async function replaceSlotAction(
  courseId: string,
  slotId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(slotId)) return NOT_FOUND;
  const parsed = parseSlotChange(found.term, {
    validFrom: field(form, "validFrom"),
    weekday: field(form, "weekday"),
    startTime: field(form, "startTime"),
    endTime: field(form, "endTime"),
    location: field(form, "location"),
  });
  if (!parsed.ok) return { errors: parsed.errors };
  return confirmingLostMarks(form, (options) => {
    const result = replaceSlotFrom(found.db, found.course, slotId, parsed.change, options);
    if (!result.ok) return result.reason === "not_found" ? NOT_FOUND : { errors: { [result.field]: result.message } };
    refresh();
    return DONE;
  });
}

export async function deleteSlotAction(
  courseId: string,
  slotId: string,
  confirmLostMarks: boolean = false,
): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(slotId)) return NOT_FOUND;
  // From the browser, so the type is not trusted: only a real `true` counts.
  return confirmingLostMarks(confirmLostMarks === true, (options) => {
    if (!deleteScheduleSlot(found.db, found.course, slotId, options)) return NOT_FOUND;
    refresh();
    return DONE;
  });
}

// ---- Assessments ----

function parseAssessment(term: TermPeriod, form: FormData) {
  return assessmentSchema(term).safeParse({
    name: field(form, "name"),
    kind: field(form, "kind"),
    date: field(form, "date"),
    weight: field(form, "weight"),
  });
}

function assessmentOutcome(result: AssessmentResult): FormState {
  if (result.ok) {
    refresh();
    return DONE;
  }
  if (result.reason === "not_found") return NOT_FOUND;
  return { errors: { name: "Esta disciplina já tem uma avaliação com esse nome." } };
}

export async function createAssessmentAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found) return NOT_FOUND;
  const parsed = parseAssessment(found.term, form);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  return assessmentOutcome(createAssessment(found.db, found.course, parsed.data));
}

export async function updateAssessmentAction(
  courseId: string,
  assessmentId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const found = await userCourse(courseId);
  if (!found || !isUuid(assessmentId)) return NOT_FOUND;
  const parsed = parseAssessment(found.term, form);
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  return assessmentOutcome(updateAssessment(found.db, found.course, assessmentId, parsed.data));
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

  return confirmingLostMarks(form, (options) => {
    createHoliday(found.db, found.term.id, parsed.data, options);
    refresh();
    return DONE;
  });
}

// The student only sends the dates they checked. Titles and the list itself
// are computed again here from the term, so nothing outside it can be added.
export async function addNationalHolidaysAction(termId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const found = await userTerm(termId);
  if (!found) return NOT_FOUND;
  const chosen = new Set(form.getAll("date").filter((value) => typeof value === "string"));
  const holidays = brazilianHolidaysBetween(found.term.startDate, found.term.endDate)
    .filter((holiday) => chosen.has(holiday.date))
    .map(({ date, title }) => ({ date, title }));
  if (holidays.length === 0) return { errors: { form: "Marque pelo menos um feriado para adicionar." } };

  return confirmingLostMarks(form, (options) => {
    addHolidays(found.db, found.term.id, holidays, options);
    refresh();
    return DONE;
  });
}

export async function updateHolidayAction(
  termId: string,
  holidayId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const found = await userTerm(termId);
  if (!found || !isUuid(holidayId)) return NOT_FOUND;
  const parsed = holidaySchema(found.term).safeParse({ title: field(form, "title"), date: field(form, "date") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  return confirmingLostMarks(form, (options) => {
    if (!updateHoliday(found.db, found.term.id, holidayId, parsed.data, options)) return NOT_FOUND;
    refresh();
    return DONE;
  });
}

export async function deleteHolidayAction(termId: string, holidayId: string): Promise<FormState> {
  const found = await userTerm(termId);
  if (!found || !isUuid(holidayId) || !deleteHoliday(found.db, found.term.id, holidayId)) return NOT_FOUND;
  refresh();
  return DONE;
}

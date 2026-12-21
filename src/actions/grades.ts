"use server";

// Server Functions of grades and attendance settings (stage 3). Every value
// is checked again here and in src/db/grades.ts, which also checks that the
// course or assessment belongs to the current user.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import { type GradeWrite, saveAttendanceSettings, saveGradingRule, setGrade, setMissed } from "@/db/grades";
import { getCurrentUser } from "@/db/users";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { attendanceSettingsSchema, fieldErrors } from "@/domain/schemas";

function outcome(result: GradeWrite, field = "form"): FormState {
  if (!result.ok) return result.reason === "not_found" ? NOT_FOUND : { errors: { [field]: result.message } };
  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

// `text` as typed ("7,5"); empty clears the grade.
export async function setGradeAction(assessmentId: string, text: string): Promise<FormState> {
  const typed = z.string().max(40).safeParse(text);
  if (!isUuid(assessmentId) || !typed.success) return NOT_FOUND;
  const user = await getCurrentUser();
  return outcome(setGrade(await getDb(), user.id, assessmentId, typed.data), "grade");
}

export async function setMissedAction(assessmentId: string, missed: boolean): Promise<FormState> {
  const value = z.boolean().safeParse(missed);
  if (!isUuid(assessmentId) || !value.success) return NOT_FOUND;
  const user = await getCurrentUser();
  return outcome(setMissed(await getDb(), user.id, assessmentId, value.data));
}

export async function saveGradingRuleAction(courseId: string, rule: unknown): Promise<FormState> {
  if (!isUuid(courseId)) return NOT_FOUND;
  const parsed = gradingRuleSchema.safeParse(rule);
  if (!parsed.success) return { errors: { form: parsed.error.issues[0].message } };
  const user = await getCurrentUser();
  return outcome(saveGradingRule(await getDb(), user.id, courseId, parsed.data));
}

export async function saveAttendanceSettingsAction(
  courseId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  if (!isUuid(courseId)) return NOT_FOUND;
  const field = (key: string) => form.get(key) ?? undefined;
  const parsed = attendanceSettingsSchema.safeParse({
    workloadHours: field("workloadHours"),
    minimumAttendance: field("minimumAttendance"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const user = await getCurrentUser();
  return outcome(saveAttendanceSettings(await getDb(), user.id, courseId, parsed.data));
}

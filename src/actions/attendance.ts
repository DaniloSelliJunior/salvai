"use server";

// Server Functions of the attendance card: the mark and the length of one
// lesson. The owner, the date and the hours of the lesson are checked in
// src/db/attendance.ts, inside the transaction that writes.

import { revalidatePath } from "next/cache";
import { NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import { type AttendanceMark, type LessonWrite, markLessonsAttended, setLessonHours, setLessonMark } from "@/db/attendance";
import { getCurrentUser } from "@/db/users";
import { localIsoDate } from "@/domain/current-term";
import { fieldErrors, lessonHoursSchema, lessonMarkSchema } from "@/domain/schemas";

function outcome(result: LessonWrite): FormState {
  if (!result.ok)
    return result.reason === "not_found" ? NOT_FOUND : { errors: { [result.field]: result.message } };
  const course = `/terms/${result.termId}/courses/${result.courseId}`;
  revalidatePath(course);
  revalidatePath(`${course}/grades`);
  revalidatePath(`${course}/attendance`);
  return { errors: {}, done: true };
}

// `mark` null clears it. `absenceHours` only matters for "partial".
export async function setLessonMarkAction(
  lessonId: string,
  mark: AttendanceMark | null,
  absenceHours: number | null = null,
): Promise<FormState> {
  if (!isUuid(lessonId)) return NOT_FOUND;
  const parsed = lessonMarkSchema.safeParse({ mark, hours: mark === "partial" ? absenceHours : null });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const user = await getCurrentUser();
  const { mark: value, hours } = parsed.data;
  return outcome(setLessonMark(await getDb(), user.id, lessonId, { mark: value, absenceHours: hours, today: localIsoDate() }));
}

// "Marcar as N como Fui": the lessons the student saw without a mark.
export async function markLessonsAttendedAction(courseId: string, lessonIds: string[]): Promise<FormState> {
  if (!isUuid(courseId) || !Array.isArray(lessonIds) || lessonIds.length > 1000 || !lessonIds.every(isUuid)) return NOT_FOUND;
  const user = await getCurrentUser();
  return outcome(markLessonsAttended(await getDb(), user.id, courseId, lessonIds, localIsoDate()));
}

// `hours` null goes back to the length of the schedule.
export async function setLessonHoursAction(lessonId: string, hours: number | null): Promise<FormState> {
  if (!isUuid(lessonId)) return NOT_FOUND;
  const parsed = lessonHoursSchema.safeParse({ hours });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  const user = await getCurrentUser();
  return outcome(setLessonHours(await getDb(), user.id, lessonId, parsed.data.hours));
}

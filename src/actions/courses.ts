"use server";

// Server Functions called by the forms. Next.js checks that they come from
// this app's own pages (Origin vs Host), so they need no extra guard.
// File uploads do not come here: they use POST /api/materials, because
// Server Functions accept at most 1 MB.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import { deleteCourse, updateCourse } from "@/db/course-edits";
import { findUserTerm } from "@/db/materials";
import { createCourse } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { courseSchema, fieldErrors } from "@/domain/schemas";

export async function createCourseAction(termId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = courseSchema.safeParse({
    name: form.get("name"),
    professor: form.get("professor") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  if (!isUuid(termId)) return NOT_FOUND;

  const user = await getCurrentUser();
  const db = await getDb();
  if (!findUserTerm(db, user.id, termId)) return NOT_FOUND;
  const result = createCourse(db, termId, parsed.data);
  if (!result.ok) return failure(result, "Este semestre já tem uma disciplina com esse nome.");

  revalidatePath("/", "layout");
  redirect(`/terms/${termId}/courses/${result.value.id}`);
}

export async function updateCourseAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = courseSchema.safeParse({
    name: form.get("name"),
    professor: form.get("professor") ?? "",
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  if (!isUuid(courseId)) return NOT_FOUND;

  const user = await getCurrentUser();
  const result = updateCourse(await getDb(), user.id, courseId, parsed.data);
  if (!result.ok) return failure(result, "Este semestre já tem uma disciplina com esse nome.");

  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

// The screen of the course is gone with it: back to the term.
export async function deleteCourseAction(courseId: string): Promise<FormState> {
  if (!isUuid(courseId)) return NOT_FOUND;
  const user = await getCurrentUser();
  const termId = deleteCourse(await getDb(), user.id, courseId);
  if (!termId) return NOT_FOUND;

  revalidatePath("/", "layout");
  redirect(`/terms/${termId}`);
}

"use server";

// Server Functions called by the forms. Next.js checks that they come from
// this app's own pages (Origin vs Host), so they need no extra guard.
// File uploads do not come here: they use POST /api/materials, because
// Server Functions accept at most 1 MB.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import { findUserTerm } from "@/db/materials";
import {
  createCourse,
  createTerm,
  renameCourse,
  renameTerm,
  type SaveResult,
} from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import {
  courseNameSchema,
  courseSchema,
  fieldErrors,
  termNameSchema,
  termSchema,
  type FieldErrors,
} from "@/domain/schemas";

export type FormState = { errors: FieldErrors; done?: boolean };

const NOT_FOUND: FormState = { errors: { form: "Não encontrado. Recarregue a página." } };

function failure<T>(result: Extract<SaveResult<T>, { ok: false }>, duplicateMessage: string): FormState {
  return result.reason === "duplicate_name"
    ? { errors: { name: duplicateMessage } }
    : NOT_FOUND;
}

// IDs arrive from the page and could be tampered with: always re-check them.
const isUuid = (value: string) => z.uuid().safeParse(value).success;

export async function createTermAction(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = termSchema.safeParse({
    name: form.get("name"),
    startDate: form.get("startDate"),
    endDate: form.get("endDate"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };

  const user = await getCurrentUser();
  const result = createTerm(await getDb(), user.id, parsed.data);
  if (!result.ok) return failure(result, "Você já tem um semestre com esse nome.");

  revalidatePath("/", "layout");
  redirect(`/terms/${result.value.id}`);
}

export async function renameTermAction(termId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = termNameSchema.safeParse(form.get("name"));
  if (!parsed.success) return { errors: { name: parsed.error.issues[0].message } };
  if (!isUuid(termId)) return NOT_FOUND;

  const user = await getCurrentUser();
  const result = renameTerm(await getDb(), user.id, termId, parsed.data);
  if (!result.ok) return failure(result, "Você já tem um semestre com esse nome.");

  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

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

export async function renameCourseAction(courseId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = courseNameSchema.safeParse(form.get("name"));
  if (!parsed.success) return { errors: { name: parsed.error.issues[0].message } };
  if (!isUuid(courseId)) return NOT_FOUND;

  const user = await getCurrentUser();
  const result = renameCourse(await getDb(), user.id, courseId, parsed.data);
  if (!result.ok) return failure(result, "Este semestre já tem uma disciplina com esse nome.");

  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

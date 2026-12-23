"use server";

// Server Functions called by the forms. Next.js checks that they come from
// this app's own pages (Origin vs Host), and getDb() that the Host is this
// computer.
// File uploads do not come here: they use POST /api/materials, because
// Server Functions accept at most 1 MB.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { failure, NOT_FOUND, isUuid, type FormState } from "@/actions/form-state";
import { getDb } from "@/db";
import { createTerm, renameTerm } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { fieldErrors, termNameSchema, termSchema } from "@/domain/schemas";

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

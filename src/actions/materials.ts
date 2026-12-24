"use server";

// Server Functions of the "⋯" menu of a file. Uploads use POST /api/materials,
// and the readings, src/actions/readings.ts.

import { revalidatePath } from "next/cache";
import { type FormState, NOT_FOUND, isUuid } from "@/actions/form-state";
import { getDb } from "@/db";
import { moveMaterial, renameMaterial } from "@/db/material-edits";
import { getCurrentUser } from "@/db/users";
import { TERM_WIDE } from "@/domain/material-place";
import { materialNameSchema } from "@/domain/schemas";
import { deleteMaterial } from "@/services/delete-material";
import { getFileStorage } from "@/storage";

function done(): FormState {
  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

export async function renameMaterialAction(materialId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const name = materialNameSchema.safeParse(form.get("name"));
  if (!name.success) return { errors: { name: name.error.issues[0].message } };
  if (!isUuid(materialId)) return NOT_FOUND;
  const user = await getCurrentUser();
  return renameMaterial(await getDb(), user.id, materialId, name.data) ? done() : NOT_FOUND;
}

export async function moveMaterialAction(materialId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const place = String(form.get("place") ?? "");
  if (!isUuid(materialId)) return NOT_FOUND;
  if (place !== TERM_WIDE && !isUuid(place)) return { errors: { place: "Escolha para onde o arquivo vai." } };
  const user = await getCurrentUser();
  const result = moveMaterial(await getDb(), user.id, materialId, place === TERM_WIDE ? null : place);
  if (result.ok) return done();
  return result.reason === "course_not_found" ? { errors: { place: "Escolha uma disciplina deste semestre." } } : NOT_FOUND;
}

export async function deleteMaterialAction(materialId: string): Promise<FormState> {
  if (!isUuid(materialId)) return NOT_FOUND;
  const user = await getCurrentUser();
  const result = await deleteMaterial({ db: await getDb(), storage: await getFileStorage() }, user.id, materialId);
  if (!result.ok)
    return result.reason === "being_read"
      ? { errors: { form: "A IA está lendo este arquivo agora. Espere a leitura terminar e tente de novo." } }
      : NOT_FOUND;
  if (result.fileLeft)
    return {
      errors: {
        form: `O arquivo saiu do app, mas a cópia no disco não pôde ser apagada (pasta files, nome ${materialId}). Recarregue a página.`,
      },
    };
  return done();
}

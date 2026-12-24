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
import { deleteTerm, updateTerm } from "@/db/term-edits";
import { createTerm } from "@/db/terms";
import { getCurrentUser } from "@/db/users";
import { fieldErrors, termSchema } from "@/domain/schemas";
import { describeSlot } from "@/domain/slot-conflict";
import { type TermDatesChange, termDatesChangeMessage } from "@/domain/term-dates";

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

export async function updateTermAction(termId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const parsed = termSchema.safeParse({
    name: form.get("name"),
    startDate: form.get("startDate"),
    endDate: form.get("endDate"),
  });
  if (!parsed.success) return { errors: fieldErrors(parsed.error) };
  if (!isUuid(termId)) return NOT_FOUND;

  const user = await getCurrentUser();
  const confirmed = form.get("confirmLostMarks") === "true";
  const result = updateTerm(await getDb(), user.id, termId, parsed.data, { confirmed });
  if (!result.ok) {
    if (result.reason === "needs_confirmation") return askAboutDates(result.change);
    if (result.reason === "slot_conflict") {
      const [a, b] = result.slots.map(describeSlot);
      return {
        errors: {
          form: `Com estas datas, dois horários de ${result.courseName} ficam ao mesmo tempo: ${a}; e ${b}. Corrija um deles antes.`,
        },
      };
    }
    return result.reason === "duplicate_name"
      ? failure({ ok: false, reason: "duplicate_name" }, "Você já tem um semestre com esse nome.")
      : NOT_FOUND;
  }

  revalidatePath("/", "layout");
  return { errors: {}, done: true };
}

// The same second step as the other changes that erase marks. Without a mark
// to lose, the question is a neutral one.
function askAboutDates(change: TermDatesChange): FormState {
  return {
    errors: { form: termDatesChangeMessage(change) },
    needsConfirmation: true,
    lostMarks: change.lostMarks.lessons,
    ...(change.lostMarks.lessons === 0 && {
      question: { title: "Mudar as datas do semestre?", confirm: "Salvar mesmo assim" },
    }),
  };
}

// The term is gone: back to the current one, or to "Novo semestre".
export async function deleteTermAction(termId: string): Promise<FormState> {
  if (!isUuid(termId)) return NOT_FOUND;
  const user = await getCurrentUser();
  const result = deleteTerm(await getDb(), user.id, termId);
  if (!result.ok) {
    return result.reason === "not_empty"
      ? { errors: { form: "Este semestre tem disciplinas ou arquivos. Apague-os antes." } }
      : NOT_FOUND;
  }

  revalidatePath("/", "layout");
  redirect("/");
}

"use server";

// Server Functions of the AI review screen (stage 2, step 10). They check
// the reading belongs to the current user; confirmReading() checks every
// value again (src/services/confirm-reading.ts).

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isUuid } from "@/actions/form-state";
import { aiConfigured } from "@/config";
import { getDb } from "@/db";
import { getCurrentUser } from "@/db/users";
import { NOT_CONFIGURED_MESSAGE } from "@/domain/ai-retry";
import type { ReadingFlow } from "@/domain/ai-reading";
import { type ConfirmFailure, confirmReading, discardReading, dismissFailedReading } from "@/services/confirm-reading";
import { type ReadingRequestResult, requestReading } from "@/services/request-reading";
import { cancelReading } from "@/services/cancel-reading";
import { retryFailedReading } from "@/services/retry-reading";

const GONE: ConfirmFailure = { ok: false, reason: "not_found" };

// On success it redirects (the schedule to the Calendar, the syllabus to the
// course), with a short notice in the URL; otherwise it returns why. A
// refused review is shown again with what the database has now: the course
// may have gotten an assessment (or a slot) since the page was opened.
export async function confirmReadingAction(jobId: string, payload: unknown): Promise<ConfirmFailure> {
  if (!isUuid(jobId)) return GONE;
  const user = await getCurrentUser();
  const result = confirmReading(await getDb(), user.id, jobId, payload);
  if (!result.ok) {
    if (result.reason === "invalid") revalidatePath("/terms/[termId]/readings/[jobId]", "page");
    return result;
  }
  revalidatePath("/", "layout");
  const notice = `confirmed=${result.flow}&count=${result.count}${result.flow === "syllabus" ? `&updated=${result.updated}${result.workloadSaved ? "&workload=saved" : ""}${result.courseDataSaved ? "&course=saved" : ""}${result.ruleSaved ? "&rule=saved" : ""}` : ""}`;
  redirect(
    result.flow === "schedule"
      ? `/terms/${result.termId}/calendar?${notice}`
      : `/terms/${result.termId}/courses/${result.courseId}?${notice}`,
  );
}

// Nothing is saved; back to where the file is.
export async function discardReadingAction(jobId: string): Promise<ConfirmFailure> {
  if (!isUuid(jobId)) return GONE;
  const user = await getCurrentUser();
  const result = discardReading(await getDb(), user.id, jobId);
  if (!result.ok) return result.reason === "not_found" ? GONE : { ok: false, reason: "not_awaiting" };
  revalidatePath("/", "layout");
  const { termId, courseId } = result.material;
  redirect(courseId ? `/terms/${termId}/courses/${courseId}` : `/terms/${termId}`);
}

// "Dispensar" on a failed reading in the list of materials (a form action).
// The page is refreshed either way: a reading that is no longer "Falhou"
// (another tab) just shows its real state.
export async function dismissReadingAction(jobId: string): Promise<void> {
  if (!isUuid(jobId)) return;
  const user = await getCurrentUser();
  dismissFailedReading(await getDb(), user.id, jobId);
  revalidatePath("/", "layout");
}

// "Tentar de novo" on a failed reading (a form action): back to the queue,
// and the processor is woken. Refreshed either way, so a reading that is no
// longer "Falhou" just shows its real state.
export async function retryReadingAction(jobId: string): Promise<void> {
  if (!isUuid(jobId)) return;
  const user = await getCurrentUser();
  retryFailedReading(await getDb(), user.id, jobId);
  revalidatePath("/", "layout");
}

// "Cancelar leitura" (a form action), from the list or from the reading screen
// (`leave`: then back to where the file is). A reading that is not active any
// more just shows its real state: the answer may have come first.
export async function cancelReadingAction(jobId: string, leave: boolean): Promise<void> {
  if (!isUuid(jobId)) return;
  const user = await getCurrentUser();
  const result = cancelReading(await getDb(), user.id, jobId);
  revalidatePath("/", "layout");
  if (!result.ok || leave !== true) return;
  const { termId, courseId } = result.material;
  redirect(courseId ? `/terms/${termId}/courses/${courseId}` : `/terms/${termId}`);
}

type Refusal = Extract<ReadingRequestResult, { ok: false }>["reason"];
const REFUSED: Record<Exclude<Refusal, "privacy_required">, string> = {
  not_found: "Arquivo não encontrado. Recarregue a página.",
  not_configured: NOT_CONFIGURED_MESSAGE,
  not_readable: "A IA não lê este arquivo: o tipo ou o tamanho não é aceito.",
  already_open: "Este arquivo já tem uma leitura em andamento ou para revisar. Recarregue a página.",
};

// "Ler plano" and "Ler horário" on a stored file: opens the reading screen, or
// answers what stopped it. The arguments come from the browser: only a real
// `true` accepts the notice.
export async function readMaterialAction(
  materialId: string,
  flow: ReadingFlow,
  acceptPrivacy = false,
): Promise<{ privacyRequired?: true; message?: string }> {
  if (!isUuid(materialId) || (flow !== "syllabus" && flow !== "schedule")) return { message: REFUSED.not_found };
  const user = await getCurrentUser();
  const result = requestReading(await getDb(), {
    userId: user.id,
    materialId,
    flow,
    acceptPrivacy: acceptPrivacy === true,
    configured: aiConfigured(),
  });
  if (!result.ok) return result.reason === "privacy_required" ? { privacyRequired: true } : { message: REFUSED[result.reason] };
  revalidatePath("/", "layout");
  redirect(`/terms/${result.termId}/readings/${result.jobId}`);
}

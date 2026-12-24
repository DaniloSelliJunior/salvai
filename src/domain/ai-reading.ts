// What the screens say about an AI reading (AGENTS.md, stage 2, step 9).
// Pure: used by the server (upload, processor) and by the upload dialog in
// the browser.

// Files go embedded in the request: 14 MB becomes about 18.7 MB in base64,
// under the 20 MB limit of a request (AGENTS.md, section 4).
export const AI_MAX_FILE_BYTES = 14 * 1024 * 1024;

export const TOO_LARGE_FOR_AI_MESSAGE = "Grande demais para leitura automática; cadastre à mão.";

// Every type the app stores today (domain/file-signature.ts) is one of these;
// a type added there later is not offered to the AI by accident.
const AI_FILE_TYPES: ReadonlySet<string> = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

export const isReadableByAi = (file: { mimeType: string; sizeBytes: number }) =>
  AI_FILE_TYPES.has(file.mimeType) && file.sizeBytes <= AI_MAX_FILE_BYTES;

export type ReadingFlow = "schedule" | "syllabus";

// The same states as ai_jobs.status (src/db/schema.ts).
export type ReadingStatus = "pending" | "running" | "awaiting_review" | "failed" | "completed" | "discarded";

export type ReadingBadge = {
  label: string;
  // Badge variant (AGENTS.md, section 16): neutral, "confira isto",
  // problem that needs action, confirmed.
  tone: "default" | "uncertain" | "risk" | "ok";
};

// The label of the latest reading of a material, or null when there is
// nothing to show (a discarded reading: the file just stays).
export function readingBadge(status: ReadingStatus): ReadingBadge | null {
  switch (status) {
    case "pending":
      return { label: "Na fila", tone: "default" };
    case "running":
      return { label: "Lendo", tone: "default" };
    case "awaiting_review":
      return { label: "Para revisar", tone: "uncertain" };
    case "failed":
      return { label: "Falhou", tone: "risk" };
    case "completed":
      return { label: "Confirmado", tone: "ok" };
    case "discarded":
      return null;
  }
}

// A reading that still changes on its own: the list refreshes while any is.
export function isReadingActive(status: ReadingStatus): boolean {
  return status === "pending" || status === "running";
}

// The readings a stored file offers, the likely one first. None while a reading
// is open. A file of the term is usually the schedule print; its plan needs a
// course to be confirmed for, so "Ler plano" waits until the term has one.
export function offeredReadings(
  file: { mimeType: string; sizeBytes: number; courseId: string | null },
  latest: ReadingStatus | null,
  termHasCourses: boolean,
): ReadingFlow[] {
  if (latest !== null && (isReadingActive(latest) || latest === "awaiting_review")) return [];
  if (!isReadableByAi(file)) return [];
  if (file.courseId) return ["syllabus", "schedule"];
  return termHasCourses ? ["schedule", "syllabus"] : ["schedule"];
}

export const readingFlowLabel: Record<ReadingFlow, string> = {
  schedule: "horário",
  syllabus: "plano de ensino",
};

// What the reading screen shows while there is nothing to review yet
// (stage 2, step 11): reading now (in the queue or running), or waiting for a
// new attempt after a rate limit, network or server failure.
export type ReadingWait =
  | { kind: "reading" }
  | { kind: "waiting"; inMs: number; attempt: number; maxAttempts: number; rateLimit: boolean };

export function readingWait(
  job: { status: ReadingStatus; attempts: number; nextAttemptAt: Date | null; errorKind: string | null },
  now: number,
  maxAttempts: number,
): ReadingWait {
  const at = job.nextAttemptAt?.getTime() ?? null;
  if (job.status === "pending" && job.attempts > 0 && at !== null && at > now)
    return {
      kind: "waiting",
      inMs: at - now,
      // The failures so far, plus the one about to be tried.
      attempt: Math.min(job.attempts + 1, maxAttempts),
      maxAttempts,
      rateLimit: job.errorKind === "rate_limit",
    };
  return { kind: "reading" };
}

// "cerca de 2 minutos": whole minutes, rounded up; under one, "menos de 1 minuto".
export function aboutText(ms: number): string {
  if (ms < 60_000) return "menos de 1 minuto";
  const minutes = Math.ceil(ms / 60_000);
  return minutes === 1 ? "1 minuto" : `${minutes} minutos`;
}

// Which screen the reading route shows (stage 2, step 11): the waiting card
// while in the queue or reading, the failure card, the review itself as soon
// as there is a draft of this version, or a short message.
export type ReadingScreen = "wait" | "failed" | "review" | "closed" | "unreadable";

export function readingScreen(status: ReadingStatus, hasDraft: boolean): ReadingScreen {
  if (status === "pending" || status === "running") return "wait";
  if (status === "failed") return "failed";
  if (status === "awaiting_review") return hasDraft ? "review" : "unreadable";
  return "closed";
}

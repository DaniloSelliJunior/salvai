// What the screens say about an AI reading (AGENTS.md, stage 2, step 9).
// Pure: used by the server (upload, processor) and by the upload dialog in
// the browser.

// Files go embedded in the request: 14 MB becomes about 18.7 MB in base64,
// under the 20 MB limit of a request (AGENTS.md, section 4).
export const AI_MAX_FILE_BYTES = 14 * 1024 * 1024;

export const TOO_LARGE_FOR_AI_MESSAGE = "Grande demais para leitura automática; cadastre à mão.";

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

export const readingFlowLabel: Record<ReadingFlow, string> = {
  schedule: "horário",
  syllabus: "plano de ensino",
};

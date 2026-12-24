// What happens to an AI reading after a failed attempt (docs/especificacao.md, section 11
// and the state diagram of section 10). Pure: the clock and the randomness
// come as arguments, so the tests choose them.

export type AiFailureKind = "rate_limit" | "network" | "server" | "permanent" | "invalid_response";

export const MAX_ATTEMPTS = 5; // rate limit, network and server, together
export const MAX_INVALID_RESPONSES = 2; // the first try and one more
export const BASE_DELAY_MS = 30_000;
export const MAX_DELAY_MS = 15 * 60_000;

// Wait before the next try after the n-th failure (n from 1): 30 s, 1 min,
// 2 min, 4 min... with up to 20% more or less at random, so two readings that
// failed together do not come back together. Never above 15 minutes.
export function retryDelayMs(failures: number, random: number): number {
  const base = BASE_DELAY_MS * 2 ** Math.max(0, failures - 1);
  const jitter = 0.8 + 0.4 * random; // random in [0, 1)
  return Math.min(MAX_DELAY_MS, Math.round(base * jitter));
}

export type JobCounters = { attempts: number; invalidResponses: number };

export type RetryDecision =
  | { status: "pending"; attempts: number; invalidResponses: number; nextAttemptAt: number }
  | { status: "failed"; attempts: number; invalidResponses: number; nextAttemptAt: null };

export function decideAfterFailure(
  job: JobCounters,
  kind: AiFailureKind,
  now: number,
  random: number,
): RetryDecision {
  if (kind === "permanent") {
    return { status: "failed", ...job, nextAttemptAt: null };
  }
  if (kind === "invalid_response") {
    const invalidResponses = job.invalidResponses + 1;
    // One more try right away: a different answer may come in format.
    return invalidResponses >= MAX_INVALID_RESPONSES
      ? { status: "failed", attempts: job.attempts, invalidResponses, nextAttemptAt: null }
      : { status: "pending", attempts: job.attempts, invalidResponses, nextAttemptAt: now };
  }
  const attempts = job.attempts + 1;
  return attempts >= MAX_ATTEMPTS
    ? { status: "failed", attempts, invalidResponses: job.invalidResponses, nextAttemptAt: null }
    : {
        status: "pending",
        attempts,
        invalidResponses: job.invalidResponses,
        nextAttemptAt: now + retryDelayMs(attempts, random),
      };
}

// A reading left "running" by a processor that died (the app restarted in
// the middle of it). It counts as an attempt of the "network" kind: the
// connection to the provider was lost mid-call. Five interruptions in a row
// (a file that crashes the app every time, say) end in "falhou" instead of a
// loop.
export const INTERRUPTED_MESSAGE = "A leitura foi interrompida no meio (o app reiniciou).";

// The same count for a reading whose result the database refused (a full
// disk, say): the processor puts it back in the queue before the next one.
export const NOT_SAVED_MESSAGE = "A leitura foi interrompida no meio (o app não conseguiu gravar o resultado).";

// The reading needs a provider that is not configured yet (stage 2, step 11).
export const NOT_CONFIGURED_MESSAGE = "A leitura por IA ainda não está configurada.";

// The provider refused the API key (step 11). Fixed: never the provider's text.
export const KEY_REJECTED_MESSAGE = "A chave da IA não foi aceita pelo Google.";

// The provider's quota for the day is over (a 429 "per day", or a wait of
// more than an hour). The hours are rounded up, so "Tentar de novo" at that
// time does not come too early; without a wait, no number.
export function dailyLimitMessage(retryAfterMs: number | null): string {
  if (retryAfterMs === null) return "O limite diário da IA acabou. Tente de novo mais tarde.";
  const hours = Math.max(1, Math.ceil(retryAfterMs / 3_600_000));
  return `O limite diário da IA acabou. Tente de novo mais tarde (em cerca de ${hours} h).`;
}

// The short message saved in ai_jobs.error and shown next to "cadastrar à
// mão". Fixed per kind: it never carries the file content, the raw answer or
// whatever text the provider put in its error.
export function failureMessage(kind: AiFailureKind): string {
  switch (kind) {
    case "rate_limit":
      return "O limite de uso da IA foi atingido.";
    case "network":
      return "O provedor de IA não respondeu (rede ou tempo esgotado).";
    case "server":
      return "O provedor de IA teve um erro no servidor.";
    case "permanent":
      return "O provedor de IA recusou o pedido.";
    case "invalid_response":
      return "A resposta da IA veio fora do formato esperado.";
  }
}

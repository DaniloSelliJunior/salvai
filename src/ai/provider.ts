// The AI provider behind an interface (docs/especificacao.md, section 4): Gemini today,
// another one tomorrow, a fake one in the tests. The provider only sends the
// file, or a text, and returns the raw text; parsing the JSON and checking it with Zod is
// our code's job (src/ai/response.ts), so every provider is checked the same way.

export type AiFile = {
  bytes: Uint8Array;
  mimeType: string; // the type detected from the bytes: application/pdf, image/png...
};

// What the model reads: a file OR a text the app already has (the grading
// rule copied from the plan), never both nor neither.
export type AiInput = { file: AiFile; text?: never } | { text: string; file?: never };

export type AiCall = AiInput & {
  instructions: string; // ours, fixed per flow
  // JSON Schema generated from Zod. Every flow sends it; only the control call
  // of `npm run ai:check` leaves it out.
  responseSchema?: Record<string, unknown>;
  // Told about each model the provider tries in this call, and how it went
  // (docs/especificacao.md, section 4): the server log and the manual scripts say
  // which model answered. Only the model's name and an HTTP status, never
  // the file or the answer. Providers with a single model may not call it.
  onAttempt?: (attempt: AiModelAttempt) => void;
  // Aborted by the caller: "Cancelar leitura".
  cancelled?: AbortSignal;
};

export type AiRequest = AiCall & {
  signal: AbortSignal; // aborted when the time limit runs out or the student cancels
};

export type AiModelAttempt = {
  model: string;
  // answered: the model gave an answer (still checked by our code);
  // daily_limit: its quota of the day ran out now, the next model is tried;
  // skipped_daily_limit: not called, its quota of the day was already out;
  // overloaded: 503, the next model is tried;
  // failed: any other error, which ends the call (no other model is tried).
  outcome: "answered" | "daily_limit" | "skipped_daily_limit" | "overloaded" | "failed";
  httpStatus?: number;
};

export function describeAttempt({ model, outcome, httpStatus }: AiModelAttempt): string {
  switch (outcome) {
    case "answered":
      return `modelo ${model} respondeu`;
    case "daily_limit":
      return `modelo ${model} bateu o limite diário`;
    case "skipped_daily_limit":
      return `modelo ${model} pulado (limite diário)`;
    case "overloaded":
      return `modelo ${model} sobrecarregado (HTTP 503)`;
    case "failed":
      return `modelo ${model} falhou${httpStatus ? ` (HTTP ${httpStatus})` : ""}`;
  }
}

export interface AiProvider {
  // Resolves with the model's text. Fails only with AiError.
  generate(request: AiRequest): Promise<string>;
}

// What the queue (stage 2, step 7) needs to know about a failure:
// - rate_limit, network, server: count towards the 5 attempts, with growing waits;
// - permanent: straight to "falhou" (400, 402, 403, invalid key).
export type AiErrorKind = "rate_limit" | "network" | "server" | "permanent";

export class AiError extends Error {
  readonly kind: AiErrorKind;
  // The HTTP status of the provider's answer, when there was one (only for
  // diagnostics such as `npm run ai:check`; never the provider's text).
  readonly httpStatus?: number;
  // The provider's own explanation, cut and with anything that looks like a
  // key removed. ONLY `npm run ai:check` reads it, because it sends
  // synthetic files: the app (processor, ai_jobs, logs) never reads or keeps
  // it, since the provider's text could quote a student's file.
  readonly detail?: string;

  constructor(
    kind: AiErrorKind,
    message: string,
    options?: { cause?: unknown; httpStatus?: number; detail?: string },
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = "AiError";
    this.kind = kind;
    this.httpStatus = options?.httpStatus;
    this.detail = options?.detail;
  }

  get retryable(): boolean {
    return this.kind !== "permanent";
  }
}

// No provider is configured yet. Permanent, with its own message on screen
// ("A leitura por IA ainda não está configurada"), not "recusou o pedido".
export class AiNotConfiguredError extends AiError {
  constructor() {
    super("permanent", "Nenhum provedor de IA configurado.");
    this.name = "AiNotConfiguredError";
  }
}

// The provider refused our key (401, 403: invalid, expired, revoked, no
// permission). Permanent, with its own fixed message on screen ("A chave da
// IA não foi aceita pelo Google."), never the provider's own text.
export class AiKeyRejectedError extends AiError {
  constructor(httpStatus?: number, detail?: string) {
    super("permanent", "A chave da IA não foi aceita.", { httpStatus, detail });
    this.name = "AiKeyRejectedError";
  }
}

// The provider's quota for the DAY ran out (a 429 that says "per day", or
// asks to wait more than an hour). Permanent: the queue's waits of minutes
// would only spend attempts. The reading fails with its own message, and
// "Tentar de novo" stays. `retryAfterMs` is the wait the provider asked for,
// when it said one; only the provider reads the provider's text to find it.
export class AiDailyLimitError extends AiError {
  readonly retryAfterMs?: number;

  constructor(retryAfterMs?: number, httpStatus?: number, detail?: string) {
    super("permanent", "O limite diário do provedor de IA acabou.", { httpStatus, detail });
    this.name = "AiDailyLimitError";
    this.retryAfterMs = retryAfterMs;
  }
}

// The student gave up on the reading. Never counts as an attempt.
export class AiCancelledError extends AiError {
  constructor() {
    super("permanent", "O pedido à IA foi cancelado.");
    this.name = "AiCancelledError";
  }
}

export const DEFAULT_AI_TIMEOUT_MS = 120_000;

// Calls the provider with a time limit. When it runs out, the request is
// aborted and the call fails as a network error (it counts as an attempt).
// The race also covers a provider that ignores the signal: the call never
// waits longer than the limit. A cancelled request ends the same way, at
// once; cancelled before the call, the provider is not even called.
export async function callAi(
  provider: AiProvider,
  { cancelled, ...request }: AiCall,
  timeoutMs: number = DEFAULT_AI_TIMEOUT_MS,
): Promise<string> {
  // The type already says so; this is for a value that got around it.
  if ((request.file === undefined) === (request.text === undefined))
    throw new AiError("permanent", "O pedido à IA precisa de um arquivo ou de um texto, só um dos dois.");
  if (cancelled?.aborted) throw new AiCancelledError();
  const controller = new AbortController();
  const timedOut = () => new AiError("network", `O provedor de IA não respondeu em ${Math.round(timeoutMs / 1000)} s.`);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(timedOut());
    }, timeoutMs);
  });
  let onCancel: (() => void) | undefined;
  const cancellation = new Promise<never>((_, reject) => {
    onCancel = () => {
      controller.abort();
      reject(new AiCancelledError());
    };
    cancelled?.addEventListener("abort", onCancel, { once: true });
  });

  try {
    return await Promise.race([provider.generate({ ...request, signal: controller.signal }), timeout, cancellation]);
  } catch (error) {
    if (cancelled?.aborted) throw new AiCancelledError();
    if (controller.signal.aborted) throw timedOut();
    if (error instanceof AiError) throw error;
    // A provider must fail with AiError. Anything else is a bug in our code,
    // and repeating it would only spend the quota.
    throw new AiError("permanent", "Erro inesperado ao chamar o provedor de IA.", { cause: error });
  } finally {
    clearTimeout(timer);
    if (onCancel) cancelled?.removeEventListener("abort", onCancel);
  }
}

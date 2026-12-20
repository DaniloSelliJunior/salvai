import { AiDailyLimitError, AiError, AiKeyRejectedError, type AiProvider, type AiRequest } from "./provider";

// The real provider (AGENTS.md, section 4 and stage 2, step 11): Gemini,
// through the Interactions API of the official SDK (@google/genai), with the
// file embedded in the request (never the Files API; the 14 MB limit is
// checked before). It only sends and returns the text: our code parses it
// and checks it with Zod (src/ai/response.ts), as for every provider.
//
// Retries are ours alone (the queue, src/domain/ai-retry.ts). The SDK would
// repeat on its own in two ways, both turned off in EVERY request:
// - maxRetries: 0 (its own loop repeats 408, 409, 429, 5XX and connection
//   errors up to 4 times by default);
// - automatic_continuation: false (otherwise a response cut in the middle
//   makes new requests to continue it).
//
// The API key is read by the caller from process.env and given to the SDK
// client; it never goes to a log, an error message, the database or a draft.
// The errors we throw carry fixed messages, never the provider's text; the
// provider's explanation goes only in AiError.detail, read by ai:check alone.

export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

// The part of the SDK client we use, so the tests can inject a fake one.
export type GeminiCreateParams = {
  model: string;
  system_instruction: string;
  input: Array<
    | { type: "text"; text: string }
    | { type: "document"; data: string; mime_type: string }
    | { type: "image"; data: string; mime_type: string }
  >;
  response_format: { type: "text"; mime_type: "application/json"; schema?: Record<string, unknown> };
  store: false;
  automatic_continuation: false;
};
export type GeminiRequestOptions = { maxRetries: 0; signal: AbortSignal };
export type GeminiInteraction = { status?: string; output_text?: string };

export type GeminiClient = {
  interactions: {
    create(params: GeminiCreateParams, options: GeminiRequestOptions): Promise<GeminiInteraction>;
  };
};

export const DETAIL_MAX_LENGTH = 300;

// The error body the SDK keeps (code and message), or its message, whole.
function errorText(error: unknown): string {
  if (typeof error !== "object" || error === null) return "";
  const { body, message } = error as { body?: unknown; message?: unknown };
  return typeof body === "string" && body.trim() !== "" ? body : typeof message === "string" ? message : "";
}

// The provider's explanation of a refused request, for `npm run ai:check`
// and `npm run ai:measure` only (AiError.detail). Anything that looks like a
// key is removed before cutting.
export function errorDetail(error: unknown): string | undefined {
  const clean = errorText(error)
    .replace(/AIza[0-9A-Za-z_-]*/g, "[chave removida]")
    .replace(/((?:api[_-]?)?key["']?\s*[:=]\s*["']?)[^\s"'&,}]+/gi, "$1[chave removida]")
    .replace(/\s+/g, " ")
    .trim();
  if (clean === "") return undefined;
  return clean.length > DETAIL_MAX_LENGTH ? `${clean.slice(0, DETAIL_MAX_LENGTH - 1)}…` : clean;
}

// A 429 is about the day's quota when Google says "per day" (in the message
// or in the quota's name, "...PerDay...") or asks to wait longer than this.
export const DAILY_LIMIT_MIN_WAIT_MS = 60 * 60_000;

const UNIT_MS: Record<string, number> = { h: 3_600_000, m: 60_000, s: 1000, ms: 1 };

// The wait Google asks for in a 429, in ms: "Please retry in 11h4m11s" (or
// "39.2s", "500ms") in the message, or "retryDelay": "39851s" in the details.
// Null when it says none. Read only here: the rest of the app gets numbers.
export function quotaRetryAfterMs(text: string): number | null {
  const sentence = /retry in\s+((?:\d+(?:\.\d+)?(?:ms|h|m|s))+)/i.exec(text);
  if (sentence) {
    let total = 0;
    for (const [, value, unit] of sentence[1].matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/gi)) {
      total += Number(value) * UNIT_MS[unit.toLowerCase()];
    }
    return Math.round(total);
  }
  const delay = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(text);
  return delay ? Math.round(Number(delay[1]) * 1000) : null;
}

export function isDailyQuota(text: string): boolean {
  if (/per\s*_?\s*day/i.test(text)) return true;
  const wait = quotaRetryAfterMs(text);
  return wait !== null && wait > DAILY_LIMIT_MIN_WAIT_MS;
}

// What the SDK throws: errors with an HTTP status (APIError and its
// subclasses), or without one for connection, timeout and abort.
function toAiError(error: unknown): AiError {
  const status =
    typeof error === "object" && error !== null && typeof (error as { status?: unknown }).status === "number"
      ? (error as { status: number }).status
      : undefined;
  if (status === undefined) {
    // APIConnectionError, APIConnectionTimeoutError, APIUserAbortError, a
    // failed fetch: the request did not get an answer.
    const name = error instanceof Error ? error.name : "";
    if (/Connection|Abort|Timeout|Fetch|Network/i.test(name) || error instanceof TypeError)
      return new AiError("network", "Sem resposta do provedor de IA.");
    return new AiError("permanent", "Erro inesperado ao chamar o provedor de IA.");
  }
  const details = { httpStatus: status, detail: errorDetail(error) };
  if (status === 401 || status === 403) return new AiKeyRejectedError(status, details.detail);
  if (status === 429) {
    const text = errorText(error);
    if (isDailyQuota(text)) return new AiDailyLimitError(quotaRetryAfterMs(text) ?? undefined, status, details.detail);
    return new AiError("rate_limit", "Limite de uso do provedor de IA.", details);
  }
  if (status === 408) return new AiError("network", "O provedor de IA não respondeu a tempo.", details);
  if (status >= 500) return new AiError("server", "Erro no servidor do provedor de IA.", details);
  // 400 (pedido ou schema inválido), 402, 404 (modelo inexistente), 409...
  return new AiError("permanent", `O provedor de IA recusou o pedido (${status}).`, details);
}

const base64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");

export class GeminiAiProvider implements AiProvider {
  constructor(
    private readonly client: GeminiClient,
    private readonly model: string = DEFAULT_GEMINI_MODEL,
  ) {}

  async generate(request: AiRequest): Promise<string> {
    const { file } = request;
    const fileBlock =
      file.mimeType === "application/pdf"
        ? { type: "document" as const, data: base64(file.bytes), mime_type: file.mimeType }
        : { type: "image" as const, data: base64(file.bytes), mime_type: file.mimeType };

    let interaction: GeminiInteraction;
    try {
      interaction = await this.client.interactions.create(
        {
          model: this.model,
          system_instruction: request.instructions,
          input: [{ type: "text", text: "Transcreva este arquivo seguindo as instruções." }, fileBlock],
          response_format: {
            type: "text",
            mime_type: "application/json",
            ...(request.responseSchema && { schema: request.responseSchema }),
          },
          // Nothing kept on Google's side for later (free tier keeps a stored
          // interaction for a day); we never continue an interaction.
          store: false,
          automatic_continuation: false,
        },
        { maxRetries: 0, signal: request.signal },
      );
    } catch (error) {
      throw toAiError(error);
    }
    // Blocked, cut or empty: no text, which our parser reports as an answer
    // out of the format (one new attempt, then manual entry).
    if (interaction.status !== undefined && interaction.status !== "completed") return "";
    return interaction.output_text ?? "";
  }
}

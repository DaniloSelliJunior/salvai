import {
  AiDailyLimitError,
  AiError,
  AiKeyRejectedError,
  type AiModelAttempt,
  type AiProvider,
  type AiRequest,
} from "./provider";

// The real provider (docs/especificacao.md, sections 4 and 11.4): Gemini,
// through the Interactions API of the official SDK (@google/genai), with the
// text, or the file embedded in the request (never the Files API; the 14 MB limit is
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
//
// A list of models (GEMINI_MODEL=a,b, in order of preference; stage 2, step
// 15): when a model's quota of the day runs out (AiDailyLimitError) or it is
// overloaded (503), the next one is tried in the same call, before the queue
// waits or fails. Any other error ends the call: a 400 (a model that refuses
// our schema, for example) is reported, never skipped. The models out of
// their daily quota are kept in memory until the wait Google gave (or 1 hour,
// when it gave none) and not called again before that; a restart clears it.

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

// A text goes alone; a file goes after one line that asks to read it.
function inputBlocks({ file, text }: AiRequest): GeminiCreateParams["input"] {
  if (file === undefined) return [{ type: "text", text }];
  return [
    { type: "text", text: "Transcreva este arquivo seguindo as instruções." },
    {
      type: file.mimeType === "application/pdf" ? "document" : "image",
      data: base64(file.bytes),
      mime_type: file.mimeType,
    },
  ];
}

// How long a model out of its daily quota is skipped when Google did not say
// the wait: one hour, then one call to see if it is back.
export const DAILY_LIMIT_DEFAULT_SKIP_MS = DAILY_LIMIT_MIN_WAIT_MS;

type Exhausted = { until: number; waitKnown: boolean };

export class GeminiAiProvider implements AiProvider {
  readonly models: readonly string[];
  private readonly now: () => number;
  // Models out of their daily quota, until when (ms, this process only).
  private readonly exhausted = new Map<string, Exhausted>();

  constructor(
    private readonly client: GeminiClient,
    models: string | readonly string[] = DEFAULT_GEMINI_MODEL,
    options: { now?: () => number } = {},
  ) {
    const list = [...new Set((typeof models === "string" ? [models] : models).map((m) => m.trim()).filter(Boolean))];
    this.models = list.length > 0 ? list : [DEFAULT_GEMINI_MODEL];
    this.now = options.now ?? Date.now;
  }

  async generate(request: AiRequest): Promise<string> {
    const report = (attempt: AiModelAttempt) => request.onAttempt?.(attempt);
    let overloaded: AiError | undefined;
    let lastDailyLimit: AiDailyLimitError | undefined;
    // One clock reading per decision, also for the wait left at the end: a
    // model that ran out just now keeps exactly the wait Google gave.
    let checkedAt = this.now();

    for (const model of this.models) {
      checkedAt = this.now();
      const out = this.exhausted.get(model);
      if (out && out.until > checkedAt) {
        report({ model, outcome: "skipped_daily_limit" });
        continue;
      }
      this.exhausted.delete(model);

      let interaction: GeminiInteraction;
      try {
        interaction = await this.call(model, request);
      } catch (error) {
        const aiError = toAiError(error);
        if (aiError instanceof AiDailyLimitError) {
          const known = aiError.retryAfterMs !== undefined;
          checkedAt = this.now();
          this.exhausted.set(model, {
            until: checkedAt + (aiError.retryAfterMs ?? DAILY_LIMIT_DEFAULT_SKIP_MS),
            waitKnown: known,
          });
          lastDailyLimit = aiError;
          report({ model, outcome: "daily_limit", httpStatus: aiError.httpStatus });
          continue;
        }
        if (aiError.httpStatus === 503) {
          overloaded = aiError;
          report({ model, outcome: "overloaded", httpStatus: 503 });
          continue;
        }
        report({ model, outcome: "failed", httpStatus: aiError.httpStatus });
        throw aiError;
      }
      report({ model, outcome: "answered" });
      // Blocked, cut or empty: no text, which our parser reports as an answer
      // out of the format (one new attempt, then manual entry).
      if (interaction.status !== undefined && interaction.status !== "completed") return "";
      return interaction.output_text ?? "";
    }

    // No model answered. One was only overloaded: the queue waits and tries
    // again (the models out of their daily quota are skipped then).
    if (overloaded) throw overloaded;
    // All of them are out of their daily quota: the shortest wait known.
    throw new AiDailyLimitError(this.shortestWait(checkedAt), lastDailyLimit?.httpStatus, lastDailyLimit?.detail);
  }

  private shortestWait(now: number): number | undefined {
    const waits = this.models
      .map((model) => this.exhausted.get(model))
      .filter((out): out is Exhausted => out !== undefined && out.waitKnown)
      .map((out) => Math.max(0, out.until - now));
    return waits.length > 0 ? Math.min(...waits) : undefined;
  }

  private call(model: string, request: AiRequest): Promise<GeminiInteraction> {
    return this.client.interactions.create(
      {
        model,
        system_instruction: request.instructions,
        input: inputBlocks(request),
        // The same schema for every model.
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
  }
}

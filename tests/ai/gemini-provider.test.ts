import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GEMINI_MODEL,
  DETAIL_MAX_LENGTH,
  errorDetail,
  type GeminiClient,
  quotaRetryAfterMs,
  type GeminiCreateParams,
  type GeminiRequestOptions,
  GeminiAiProvider,
} from "@/ai/gemini-provider";
import {
  AiDailyLimitError,
  AiError,
  AiKeyRejectedError,
  type AiModelAttempt,
  callAi,
  describeAttempt,
} from "@/ai/provider";
import { requestSchedule } from "@/ai/schedule";
import { requestSyllabus } from "@/ai/syllabus";

// No test calls the network: the SDK client is a fake that records the
// requests and answers what each test says.
type Call = { params: GeminiCreateParams; options: GeminiRequestOptions };

function fakeClient(answer: (call: Call) => Promise<{ status?: string; output_text?: string }>) {
  const calls: Call[] = [];
  const client: GeminiClient = {
    interactions: {
      create: (params, options) => {
        const call = { params, options };
        calls.push(call);
        return answer(call);
      },
    },
  };
  return { client, calls };
}

const ok = (text: string) => () => Promise.resolve({ status: "completed", output_text: text });
const pdf = { bytes: new Uint8Array([37, 80, 68, 70]), mimeType: "application/pdf" };
const png = { bytes: new Uint8Array([137, 80, 78, 71]), mimeType: "image/png" };

// An SDK error with an HTTP status, like APIError and its subclasses.
function httpError(status: number, message = "API key not valid. Please pass a valid API key. AIzaSECRET") {
  return Object.assign(new Error(`${status} ${message}`), { status, name: "APIError" });
}

describe("GeminiAiProvider", () => {
  it("sends every request without SDK retries nor automatic continuation, with the file embedded", async () => {
    const { client, calls } = fakeClient(ok('{"slots":[]}'));
    const provider = new GeminiAiProvider(client, "gemini-test-model");
    await requestSchedule(provider, { file: png, courseNames: ["Cálculo I"] });
    await requestSyllabus(provider, { file: pdf });

    expect(calls).toHaveLength(2);
    for (const { params, options } of calls) {
      expect(options.maxRetries).toBe(0);
      expect(params.automatic_continuation).toBe(false);
      expect(params.store).toBe(false);
      expect(params.model).toBe("gemini-test-model");
      expect(params.response_format.mime_type).toBe("application/json");
      expect(params.response_format.schema).toHaveProperty("properties");
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
    expect(calls[0].params.input[1]).toEqual({ type: "image", data: "iVBORw==", mime_type: "image/png" });
    expect(calls[1].params.input[1]).toEqual({ type: "document", data: "JVBERg==", mime_type: "application/pdf" });
    expect(calls[0].params.system_instruction).toContain("Cálculo I");
  });

  it("sends a text as a single text block, with no document, and the same options", async () => {
    const { client, calls } = fakeClient(ok("{}"));
    await callAi(new GeminiAiProvider(client), { instructions: "leia", text: "Média = P1", responseSchema: {} });
    const { params, options } = calls[0];
    expect(params.input).toEqual([{ type: "text", text: "Média = P1" }]);
    expect(params.system_instruction).toBe("leia");
    expect(params.store).toBe(false);
    expect(params.automatic_continuation).toBe(false);
    expect(options.maxRetries).toBe(0);
  });

  it("uses gemini-3.8-flash when no model is given", async () => {
    const { client, calls } = fakeClient(ok("{}"));
    await new GeminiAiProvider(client).generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal });
    expect(calls[0].params.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(DEFAULT_GEMINI_MODEL).toBe("gemini-3.8-flash");
  });

  it("leaves the schema out of response_format when the request has none (ai:check control call)", async () => {
    const { client, calls } = fakeClient(ok("{}"));
    await new GeminiAiProvider(client).generate({ instructions: "", file: pdf, signal: new AbortController().signal });
    expect(calls[0].params.response_format).toEqual({ type: "text", mime_type: "application/json" });
  });

  it("returns only the text, and nothing for a blocked, cut or empty answer", async () => {
    const generate = (answer: { status?: string; output_text?: string }) =>
      new GeminiAiProvider(fakeClient(() => Promise.resolve(answer)).client).generate({
        instructions: "",
        file: pdf,
        responseSchema: {},
        signal: new AbortController().signal,
      });
    expect(await generate({ status: "completed", output_text: '{"a":1}' })).toBe('{"a":1}');
    expect(await generate({ status: "failed", output_text: "parcial" })).toBe("");
    expect(await generate({ status: "incomplete", output_text: '{"a":' })).toBe("");
    expect(await generate({ status: "completed" })).toBe("");
  });

  it("passes the cancellation on to the SDK, and a stuck call ends as a network error", async () => {
    vi.useFakeTimers();
    try {
      let seen: AbortSignal | undefined;
      const { client } = fakeClient(
        ({ options }) =>
          new Promise((_, reject) => {
            seen = options.signal;
            options.signal.addEventListener("abort", () =>
              reject(Object.assign(new Error("Request was aborted."), { name: "APIUserAbortError" })),
            );
          }),
      );
      const call = callAi(new GeminiAiProvider(client), { instructions: "", file: pdf, responseSchema: {} }, 1000);
      const result = expect(call).rejects.toMatchObject({ kind: "network" });
      await vi.advanceTimersByTimeAsync(1000);
      await result;
      expect(seen?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [429, "rate_limit"],
    [500, "server"],
    [503, "server"],
    [504, "server"],
    [408, "network"],
    [400, "permanent"],
    [402, "permanent"],
    [404, "permanent"],
  ])("turns HTTP %i into %s", async (status, kind) => {
    const { client } = fakeClient(() => Promise.reject(httpError(status)));
    const call = new GeminiAiProvider(client).generate({
      instructions: "",
      file: pdf,
      responseSchema: {},
      signal: new AbortController().signal,
    });
    await expect(call).rejects.toMatchObject({ kind });
  });

  describe("429: the quota of the minute or of the day", () => {
    const generate = (message: string) => {
      const { client } = fakeClient(() => Promise.reject(httpError(429, message)));
      return new GeminiAiProvider(client).generate({
        instructions: "",
        file: pdf,
        responseSchema: {},
        signal: new AbortController().signal,
      });
    };

    it("is the daily limit when Google says per day, with the wait it asks for", async () => {
      const error = await generate(
        "Quota exceeded for metric: generativelanguage.googleapis.com/generate_requests_per_model_per_day, limit: 20 requests per day. Please retry in 11h4m11s.",
      ).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AiDailyLimitError);
      expect(error).toMatchObject({ kind: "permanent", httpStatus: 429, retryAfterMs: (11 * 3600 + 4 * 60 + 11) * 1000 });
      // Our fixed message, never Google's text.
      expect((error as Error).message).toBe("O limite diário do provedor de IA acabou.");
    });

    it("is the daily limit when the quota's name says PerDay, even without a wait", async () => {
      const error = await generate('{"error":{"code":429,"quotaId":"GenerateRequestsPerDayPerProjectPerModel-FreeTier"}}').catch(
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(AiDailyLimitError);
      expect((error as AiDailyLimitError).retryAfterMs).toBeUndefined();
    });

    it("is the daily limit when the wait asked is over 1 hour, also from retryDelay", async () => {
      const error = await generate('{"error":{"code":429,"details":[{"retryDelay": "7200s"}]}}').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AiDailyLimitError);
      expect((error as AiDailyLimitError).retryAfterMs).toBe(7_200_000);
    });

    it("stays a rate limit (with new attempts) for the minute's quota", async () => {
      const error = await generate("Quota exceeded: requests per minute. Please retry in 39.2s.").catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(AiDailyLimitError);
      expect(error).toMatchObject({ kind: "rate_limit" });
      await expect(generate("Please retry in 1h0m0s.")).rejects.toMatchObject({ kind: "rate_limit" }); // exactly 1 h
    });

    it.each([
      ["Please retry in 11h4m11s.", 39_851_000],
      ["retry in 2m30s", 150_000],
      ["Please retry in 39.2s", 39_200],
      ["retry in 500ms", 500],
      ['"retryDelay": "39851s"', 39_851_000],
      ["Quota exceeded.", null],
    ])("reads the wait of %j as %s ms", (text, ms) => expect(quotaRetryAfterMs(text)).toBe(ms));
  });

  it.each([401, 403])("turns HTTP %i into a rejected key, permanent", async (status) => {
    const { client } = fakeClient(() => Promise.reject(httpError(status)));
    const error = await new GeminiAiProvider(client)
      .generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiKeyRejectedError);
    expect((error as AiError).kind).toBe("permanent");
  });

  it("turns a connection failure or timeout into a network error", async () => {
    for (const name of ["APIConnectionError", "APIConnectionTimeoutError"]) {
      const { client } = fakeClient(() => Promise.reject(Object.assign(new Error("Connection error."), { name })));
      await expect(
        new GeminiAiProvider(client).generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal }),
      ).rejects.toMatchObject({ kind: "network" });
    }
    const { client } = fakeClient(() => Promise.reject(new TypeError("fetch failed")));
    await expect(
      new GeminiAiProvider(client).generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal }),
    ).rejects.toMatchObject({ kind: "network" });
  });

  it("never carries the provider's text (which may quote the key) in the error", async () => {
    for (const status of [400, 401, 403, 429, 500]) {
      const { client } = fakeClient(() => Promise.reject(httpError(status)));
      const error = (await new GeminiAiProvider(client)
        .generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal })
        .catch((e: unknown) => e)) as AiError;
      expect(error).toBeInstanceOf(AiError);
      expect(error.message).not.toContain("AIza");
      expect(error.message).not.toContain("API key not valid");
      expect(error.cause).toBeUndefined();
    }
  });

  it("keeps the provider's explanation only in detail (for ai:check), cut and without the key", async () => {
    const body = JSON.stringify({
      error: { code: "invalid_request", message: "Invalid JSON payload. key=AIzaSyFAKEFAKEFAKE123 " + "x".repeat(400) },
    });
    const sdkError = Object.assign(httpError(400), { body });
    const { client } = fakeClient(() => Promise.reject(sdkError));
    const error = (await new GeminiAiProvider(client)
      .generate({ instructions: "", file: pdf, responseSchema: {}, signal: new AbortController().signal })
      .catch((e: unknown) => e)) as AiError;
    expect(error.message).toBe("O provedor de IA recusou o pedido (400).");
    expect(error.detail).toContain("invalid_request");
    expect(error.detail).toContain("Invalid JSON payload");
    expect(error.detail).not.toContain("AIza");
    expect(error.detail).not.toContain("FAKE");
    expect(error.detail!.length).toBeLessThanOrEqual(DETAIL_MAX_LENGTH);
  });

  it("falls back to the SDK message for the detail, also without the key", () => {
    expect(errorDetail(httpError(401))).toBe("401 API key not valid. Please pass a valid API key. [chave removida]");
    expect(errorDetail({ message: 'bad "api_key": "abc123" here' })).toBe('bad "api_key": "[chave removida]" here');
    expect(errorDetail(new Error(""))).toBeUndefined();
    expect(errorDetail("texto")).toBeUndefined();
  });

  describe("a list of models (GEMINI_MODEL=a,b)", () => {
    const DAILY = "Quota exceeded: limit: 20 requests per day. Please retry in 5h0m0s.";
    const request = (onAttempt?: (attempt: AiModelAttempt) => void) => ({
      instructions: "",
      file: pdf,
      responseSchema: { type: "object" },
      signal: new AbortController().signal,
      onAttempt,
    });
    // A client that answers per model: an error, or the text.
    function perModel(answers: Record<string, () => Promise<{ status?: string; output_text?: string }>>) {
      return fakeClient(({ params }) => answers[params.model]());
    }
    function setup(answers: Parameters<typeof perModel>[0], models = ["modelo-a", "modelo-b"]) {
      let clock = 1_000_000;
      const { client, calls } = perModel(answers);
      const provider = new GeminiAiProvider(client, models, { now: () => clock });
      const attempts: AiModelAttempt[] = [];
      return {
        provider,
        calls,
        attempts,
        advance: (ms: number) => (clock += ms),
        generate: () => provider.generate(request((attempt) => attempts.push(attempt))),
        tried: () => calls.map(({ params }) => params.model),
      };
    }

    it("tries the next model in the same call when the first is out of its daily quota", async () => {
      const t = setup({ "modelo-a": () => Promise.reject(httpError(429, DAILY)), "modelo-b": ok('{"b":1}') });
      expect(await t.generate()).toBe('{"b":1}');
      expect(t.tried()).toEqual(["modelo-a", "modelo-b"]);
      expect(t.attempts).toEqual([
        { model: "modelo-a", outcome: "daily_limit", httpStatus: 429 },
        { model: "modelo-b", outcome: "answered" },
      ]);
      expect(t.attempts.map(describeAttempt)).toEqual(["modelo modelo-a bateu o limite diário", "modelo modelo-b respondeu"]);
    });

    it("remembers the model out of its daily quota until the wait Google gave, then tries it again", async () => {
      const t = setup({ "modelo-a": () => Promise.reject(httpError(429, DAILY)), "modelo-b": ok("{}") });
      await t.generate();
      await t.generate();
      // The second call does not spend a request on modelo-a.
      expect(t.tried()).toEqual(["modelo-a", "modelo-b", "modelo-b"]);
      expect(t.attempts[2]).toEqual({ model: "modelo-a", outcome: "skipped_daily_limit" });
      t.advance(5 * 3_600_000);
      await t.generate();
      expect(t.tried().slice(3)).toEqual(["modelo-a", "modelo-b"]);
    });

    it("skips a model out of its daily quota for 1 hour when Google gave no wait", async () => {
      const t = setup({
        "modelo-a": () => Promise.reject(httpError(429, "GenerateRequestsPerDayPerProjectPerModel")),
        "modelo-b": ok("{}"),
      });
      await t.generate();
      t.advance(59 * 60_000);
      await t.generate();
      expect(t.tried()).toEqual(["modelo-a", "modelo-b", "modelo-b"]);
      t.advance(60_000);
      await t.generate();
      expect(t.tried().slice(3)).toEqual(["modelo-a", "modelo-b"]);
    });

    it("tries the next model when the first is overloaded (503)", async () => {
      const t = setup({ "modelo-a": () => Promise.reject(httpError(503, "The model is overloaded.")), "modelo-b": ok('{"b":2}') });
      expect(await t.generate()).toBe('{"b":2}');
      expect(t.attempts.map((a) => a.outcome)).toEqual(["overloaded", "answered"]);
      // A 503 is not remembered: the next call starts with modelo-a again.
      await t.generate();
      expect(t.tried()).toEqual(["modelo-a", "modelo-b", "modelo-a", "modelo-b"]);
    });

    it("fails as server (the queue waits) when every model left is overloaded", async () => {
      const t = setup({
        "modelo-a": () => Promise.reject(httpError(429, DAILY)),
        "modelo-b": () => Promise.reject(httpError(503, "overloaded")),
      });
      const error = await t.generate().catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(AiDailyLimitError);
      expect(error).toMatchObject({ kind: "server", httpStatus: 503 });
    });

    it("fails with the daily limit and the SHORTEST wait when every model is out of its quota", async () => {
      const t = setup(
        {
          "modelo-a": () => Promise.reject(httpError(429, "per day. Please retry in 9h0m0s.")),
          "modelo-b": () => Promise.reject(httpError(429, "per day. Please retry in 2h30m0s.")),
          "modelo-c": () => Promise.reject(httpError(429, "GenerateRequestsPerDay")), // no wait given
        },
        ["modelo-a", "modelo-b", "modelo-c"],
      );
      const error = await t.generate().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(AiDailyLimitError);
      expect((error as AiDailyLimitError).retryAfterMs).toBe(2.5 * 3_600_000);
      expect((error as Error).message).toBe("O limite diário do provedor de IA acabou.");

      // Half an hour later, no request at all: the wait left is shorter.
      t.advance(30 * 60_000);
      const again = await t.generate().catch((e: unknown) => e);
      expect(t.calls).toHaveLength(3);
      expect((again as AiDailyLimitError).retryAfterMs).toBe(2 * 3_600_000);
      expect(t.attempts.slice(3).map((a) => a.outcome)).toEqual(["skipped_daily_limit", "skipped_daily_limit", "skipped_daily_limit"]);
    });

    it.each([
      [400, "permanent"], // a model that refuses the schema is reported, never skipped
      [401, "permanent"],
      [429, "rate_limit"], // the minute's quota: the queue waits
      [500, "server"],
    ])("does not try another model after HTTP %i", async (status, kind) => {
      const t = setup({ "modelo-a": () => Promise.reject(httpError(status, "Too many states")), "modelo-b": ok("{}") });
      await expect(t.generate()).rejects.toMatchObject({ kind, httpStatus: status });
      expect(t.tried()).toEqual(["modelo-a"]);
      expect(t.attempts).toEqual([{ model: "modelo-a", outcome: "failed", httpStatus: status }]);
    });

    it("does not try another model after a network error or an invalid answer", async () => {
      const network = setup({ "modelo-a": () => Promise.reject(new TypeError("fetch failed")), "modelo-b": ok("{}") });
      await expect(network.generate()).rejects.toMatchObject({ kind: "network" });
      expect(network.tried()).toEqual(["modelo-a"]);
      // An answer out of the format is the first model's answer: our check refuses it later.
      const invalid = setup({ "modelo-a": ok("não é JSON"), "modelo-b": ok("{}") });
      expect(await invalid.generate()).toBe("não é JSON");
      expect(invalid.tried()).toEqual(["modelo-a"]);
    });

    it("sends the same request, schema included, to every model", async () => {
      const t = setup({ "modelo-a": () => Promise.reject(httpError(503, "overloaded")), "modelo-b": ok("{}") });
      await t.generate();
      const [a, b] = t.calls;
      expect({ ...a.params, model: "" }).toEqual({ ...b.params, model: "" });
      expect(b.params.response_format.schema).toEqual({ type: "object" });
      expect(b.options.maxRetries).toBe(0);
    });

    describe("with a single model", () => {
      it("keeps exactly the wait Google gave, even with the clock moving during the call", async () => {
        let clock = 0;
        const { client } = fakeClient(() => Promise.reject(httpError(429, DAILY)));
        const provider = new GeminiAiProvider(client, ["modelo-a"], { now: () => (clock += 7) });
        await expect(provider.generate(request())).rejects.toMatchObject({ retryAfterMs: 5 * 3_600_000 });
      });

      it("fails with the daily limit and remembers it, without calling again", async () => {
        const t = setup({ "modelo-a": () => Promise.reject(httpError(429, DAILY)) }, ["modelo-a"]);
        await expect(t.generate()).rejects.toMatchObject({ retryAfterMs: 5 * 3_600_000 });
        t.advance(3_600_000);
        await expect(t.generate()).rejects.toMatchObject({ retryAfterMs: 4 * 3_600_000 });
        expect(t.calls).toHaveLength(1);
      });

      it("fails as server on a 503, and answers normally", async () => {
        const overloaded = setup({ "modelo-a": () => Promise.reject(httpError(503, "overloaded")) }, ["modelo-a"]);
        await expect(overloaded.generate()).rejects.toMatchObject({ kind: "server" });
        const fine = setup({ "modelo-a": ok('{"a":1}') }, ["modelo-a"]);
        expect(await fine.generate()).toBe('{"a":1}');
        expect(fine.attempts).toEqual([{ model: "modelo-a", outcome: "answered" }]);
      });
    });

    it("drops empty and repeated names, and falls back to the default model", () => {
      expect(new GeminiAiProvider(fakeClient(ok("{}")).client, [" a ", "", "b", "a"]).models).toEqual(["a", "b"]);
      expect(new GeminiAiProvider(fakeClient(ok("{}")).client, []).models).toEqual([DEFAULT_GEMINI_MODEL]);
    });
  });
});

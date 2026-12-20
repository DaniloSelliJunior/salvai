import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GEMINI_MODEL,
  DETAIL_MAX_LENGTH,
  errorDetail,
  type GeminiClient,
  type GeminiCreateParams,
  type GeminiRequestOptions,
  GeminiAiProvider,
} from "@/ai/gemini-provider";
import { AiError, AiKeyRejectedError, callAi } from "@/ai/provider";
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
});

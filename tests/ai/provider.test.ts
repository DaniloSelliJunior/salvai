import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { AiCancelledError, AiError, DEFAULT_AI_TIMEOUT_MS, callAi } from "@/ai/provider";

const request = {
  instructions: "leia",
  file: { bytes: new Uint8Array([1, 2, 3]), mimeType: "application/pdf" },
  responseSchema: {},
};

async function failure(promise: Promise<unknown>): Promise<AiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AiError);
    return error as AiError;
  }
  throw new Error("expected a failure");
}

// The time limit runs on Vitest's fake timers: no test waits for real.
beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(() => vi.useRealTimers());

async function timedOut(promise: Promise<unknown>, ms: number): Promise<AiError> {
  const result = failure(promise);
  await vi.advanceTimersByTimeAsync(ms);
  return result;
}

describe("callAi", () => {
  it("takes a text instead of a file", async () => {
    const provider = new FakeAiProvider([textReply("{}")]);
    await callAi(provider, { instructions: "leia", text: "Média = P1" });
    expect(provider.requests[0].text).toBe("Média = P1");
    expect(provider.requests[0].file).toBeUndefined();
  });

  it("refuses both a file and a text, or neither, without calling the provider", async () => {
    const provider = new FakeAiProvider([textReply("{}")]);
    // @ts-expect-error -- the type does not allow both
    const both = await failure(callAi(provider, { ...request, text: "Média = P1" }));
    // @ts-expect-error -- nor neither
    const neither = await failure(callAi(provider, { instructions: "leia" }));
    expect([both.kind, neither.kind]).toEqual(["permanent", "permanent"]);
    expect(provider.requests).toHaveLength(0);
  });

  it("returns the provider text and passes a signal along", async () => {
    const provider = new FakeAiProvider([textReply('{"slots":[]}')]);
    await expect(callAi(provider, request)).resolves.toBe('{"slots":[]}');
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0].signal).toBeInstanceOf(AbortSignal);
    expect(provider.requests[0].signal.aborted).toBe(false);
  });

  it("has a 120 s limit by default", async () => {
    expect(DEFAULT_AI_TIMEOUT_MS).toBe(120_000);
    const provider = new FakeAiProvider([{ type: "hang" }]);
    let settled = false;
    const call = callAi(provider, request).catch((error) => {
      settled = true;
      return error;
    });
    await vi.advanceTimersByTimeAsync(119_999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect((await call).message).toContain("120 s");
  });

  it("turns a hang into a network error and aborts the request", async () => {
    const provider = new FakeAiProvider([{ type: "hang" }]);
    const error = await timedOut(callAi(provider, request), DEFAULT_AI_TIMEOUT_MS);
    expect(error.kind).toBe("network");
    expect(error.retryable).toBe(true);
    expect(error.message).toContain("não respondeu");
    expect(provider.requests[0].signal.aborted).toBe(true);
  });

  it("gets out even when the provider ignores the signal", async () => {
    const provider = new FakeAiProvider([{ type: "hang", ignoreAbort: true }]);
    const error = await timedOut(callAi(provider, request, 20), 20);
    expect(error.kind).toBe("network");
  });

  it("cancelled during the call: ends at once and aborts the request, even one that ignores it", async () => {
    const provider = new FakeAiProvider([{ type: "hang", ignoreAbort: true }]);
    const cancel = new AbortController();
    const call = failure(callAi(provider, { ...request, cancelled: cancel.signal }));
    cancel.abort();
    expect(await call).toBeInstanceOf(AiCancelledError);
    expect(provider.requests[0].signal.aborted).toBe(true);
  });

  it("cancelled before the call: the provider is not called", async () => {
    const provider = new FakeAiProvider([]);
    const error = await failure(callAi(provider, { ...request, cancelled: AbortSignal.abort() }));
    expect(error).toBeInstanceOf(AiCancelledError);
    expect(provider.requests).toHaveLength(0);
  });

  it.each(["rate_limit", "network", "server"] as const)("keeps %s as a retryable error", async (kind) => {
    const error = await failure(callAi(new FakeAiProvider([{ type: "error", kind }]), request));
    expect(error.kind).toBe(kind);
    expect(error.retryable).toBe(true);
  });

  it("keeps a permanent error as not retryable", async () => {
    const error = await failure(callAi(new FakeAiProvider([{ type: "error", kind: "permanent" }]), request));
    expect(error.kind).toBe("permanent");
    expect(error.retryable).toBe(false);
  });

  it("turns an unexpected exception into a permanent error", async () => {
    // No reply scripted: the fake throws a plain Error, like a bug would.
    const error = await failure(callAi(new FakeAiProvider([]), request));
    expect(error.kind).toBe("permanent");
    expect(error.cause).toBeInstanceOf(Error);
  });
});

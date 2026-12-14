import { describe, expect, it } from "vitest";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { AiError, DEFAULT_AI_TIMEOUT_MS, callAi } from "@/ai/provider";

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

describe("callAi", () => {
  it("returns the provider text and passes a signal along", async () => {
    const provider = new FakeAiProvider([textReply('{"slots":[]}')]);
    await expect(callAi(provider, request)).resolves.toBe('{"slots":[]}');
    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0].signal).toBeInstanceOf(AbortSignal);
    expect(provider.requests[0].signal.aborted).toBe(false);
  });

  it("has a 120 s limit by default", () => {
    expect(DEFAULT_AI_TIMEOUT_MS).toBe(120_000);
  });

  it("turns a hang into a network error and aborts the request", async () => {
    const provider = new FakeAiProvider([{ type: "hang" }]);
    const error = await failure(callAi(provider, request, 20));
    expect(error.kind).toBe("network");
    expect(error.retryable).toBe(true);
    expect(error.message).toContain("não respondeu");
    expect(provider.requests[0].signal.aborted).toBe(true);
  });

  it("gets out even when the provider ignores the signal", async () => {
    const provider = new FakeAiProvider([{ type: "hang", ignoreAbort: true }]);
    const started = Date.now();
    const error = await failure(callAi(provider, request, 20));
    expect(error.kind).toBe("network");
    expect(Date.now() - started).toBeLessThan(2000);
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

import { describe, expect, it } from "vitest";
import {
  MAX_DELAY_MS,
  dailyLimitMessage,
  decideAfterFailure,
  failureMessage,
  retryDelayMs,
} from "@/domain/ai-retry";

describe("retryDelayMs", () => {
  it("grows from 30 s, doubling", () => {
    expect([1, 2, 3, 4].map((n) => retryDelayMs(n, 0.5))).toEqual([30_000, 60_000, 120_000, 240_000]);
  });

  it("varies up to 20% either way", () => {
    expect(retryDelayMs(1, 0)).toBe(24_000);
    expect(retryDelayMs(1, 0.999999)).toBe(36_000);
  });

  it("never passes 15 minutes", () => {
    expect(retryDelayMs(6, 0.999999)).toBe(MAX_DELAY_MS);
    expect(retryDelayMs(30, 0.999999)).toBe(MAX_DELAY_MS);
  });
});

describe("decideAfterFailure", () => {
  const fresh = { attempts: 0, invalidResponses: 0 };

  it.each(["rate_limit", "network", "server"] as const)("retries %s later, up to 5 attempts", (kind) => {
    expect(decideAfterFailure(fresh, kind, 1000, 0.5)).toEqual({
      status: "pending",
      attempts: 1,
      invalidResponses: 0,
      nextAttemptAt: 31_000,
    });
    expect(decideAfterFailure({ attempts: 3, invalidResponses: 0 }, kind, 0, 0.5)).toMatchObject({
      status: "pending",
      attempts: 4,
      nextAttemptAt: 240_000,
    });
    expect(decideAfterFailure({ attempts: 4, invalidResponses: 0 }, kind, 0, 0.5)).toEqual({
      status: "failed",
      attempts: 5,
      invalidResponses: 0,
      nextAttemptAt: null,
    });
  });

  it("fails a permanent error at once, without counting it", () => {
    expect(decideAfterFailure({ attempts: 2, invalidResponses: 0 }, "permanent", 0, 0.5)).toEqual({
      status: "failed",
      attempts: 2,
      invalidResponses: 0,
      nextAttemptAt: null,
    });
  });

  it("gives an answer out of format one more try, right away, then fails", () => {
    expect(decideAfterFailure(fresh, "invalid_response", 7000, 0.5)).toEqual({
      status: "pending",
      attempts: 0,
      invalidResponses: 1,
      nextAttemptAt: 7000,
    });
    expect(decideAfterFailure({ attempts: 1, invalidResponses: 1 }, "invalid_response", 7000, 0.5)).toEqual({
      status: "failed",
      attempts: 1,
      invalidResponses: 2,
      nextAttemptAt: null,
    });
  });

  it("has a short fixed message for each kind", () => {
    for (const kind of ["rate_limit", "network", "server", "permanent", "invalid_response"] as const) {
      expect(failureMessage(kind).length).toBeLessThanOrEqual(300);
    }
  });
});

describe("dailyLimitMessage", () => {
  it("says the wait in whole hours, rounded up, at least 1", () => {
    expect(dailyLimitMessage(39_851_000)).toBe("O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 12 h).");
    expect(dailyLimitMessage(3_600_000)).toBe("O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 1 h).");
    expect(dailyLimitMessage(10 * 60_000)).toBe("O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 1 h).");
  });

  it("has no number when the provider said no wait", () => {
    expect(dailyLimitMessage(null)).toBe("O limite diário da IA acabou. Tente de novo mais tarde.");
  });
});

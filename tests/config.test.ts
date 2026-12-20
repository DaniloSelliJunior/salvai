import { afterEach, describe, expect, it, vi } from "vitest";
import { aiProviderSetting, maxUploadBytes } from "../src/config";

afterEach(() => vi.unstubAllEnvs());

describe("maxUploadBytes", () => {
  it("defaults to 20 MB", () => {
    vi.stubEnv("MAX_UPLOAD_MB", "");
    expect(maxUploadBytes()).toBe(20 * 1024 * 1024);
  });

  it("can be lowered", () => {
    vi.stubEnv("MAX_UPLOAD_MB", "5");
    expect(maxUploadBytes()).toBe(5 * 1024 * 1024);
  });

  it.each(["21", "0", "-1", "abc"])("refuses %s", (value) => {
    vi.stubEnv("MAX_UPLOAD_MB", value);
    expect(() => maxUploadBytes()).toThrow(/MAX_UPLOAD_MB inválido/);
  });
});

describe("aiProviderSetting", () => {
  it("is none when empty or missing, and fake only when asked", () => {
    vi.stubEnv("AI_PROVIDER", "");
    expect(aiProviderSetting()).toBe("none");
    vi.stubEnv("AI_PROVIDER", " fake ");
    expect(aiProviderSetting()).toBe("fake");
  });

  it("refuses anything else, saying what is accepted", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    expect(() => aiProviderSetting()).toThrow(/AI_PROVIDER inválido: "gemini"/);
  });
});

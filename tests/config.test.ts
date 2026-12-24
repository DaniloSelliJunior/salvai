import { afterEach, describe, expect, it, vi } from "vitest";
import { aiConfigured, aiProviderSetting, geminiSettings, maxUploadBytes, modelList } from "../src/config";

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
  it("is none when empty or missing, and fake or gemini only when asked", () => {
    vi.stubEnv("AI_PROVIDER", "");
    expect(aiProviderSetting()).toBe("none");
    vi.stubEnv("AI_PROVIDER", " fake ");
    expect(aiProviderSetting()).toBe("fake");
    vi.stubEnv("AI_PROVIDER", "gemini");
    expect(aiProviderSetting()).toBe("gemini");
  });

  it("refuses anything else, saying what is accepted", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    expect(() => aiProviderSetting()).toThrow(/AI_PROVIDER inválido: "openai"/);
  });
});

describe("aiConfigured", () => {
  it.each([
    ["", "", false],
    ["gemini", "", false],
    ["gemini", "k-test", true],
    ["fake", "", true],
    ["openai", "k-test", false],
  ])("AI_PROVIDER=%s with key '%s': %s", (provider, key, expected) => {
    vi.stubEnv("AI_PROVIDER", provider);
    vi.stubEnv("GEMINI_API_KEY", key);
    expect(aiConfigured()).toBe(expected);
  });
});

describe("geminiSettings", () => {
  it("reads the key and the model, and treats blank as missing", () => {
    vi.stubEnv("GEMINI_API_KEY", " ");
    vi.stubEnv("GEMINI_MODEL", "");
    expect(geminiSettings()).toEqual({ apiKey: null, models: [] });
    vi.stubEnv("GEMINI_API_KEY", "k-test");
    vi.stubEnv("GEMINI_MODEL", "gemini-3.6-flash");
    expect(geminiSettings()).toEqual({ apiKey: "k-test", models: ["gemini-3.6-flash"] });
  });

  it("reads GEMINI_MODEL as a list in order, without spaces, empty or repeated names", () => {
    vi.stubEnv("GEMINI_MODEL", " gemini-3.8-flash , gemini-helium,, gemini-3.8-flash ,");
    expect(geminiSettings().models).toEqual(["gemini-3.8-flash", "gemini-helium"]);
    expect(modelList(undefined)).toEqual([]);
    expect(modelList(" , ")).toEqual([]);
    expect(modelList("a")).toEqual(["a"]);
  });
});

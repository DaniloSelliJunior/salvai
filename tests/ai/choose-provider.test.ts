import { afterEach, describe, expect, it, vi } from "vitest";
import { chooseAiProvider } from "@/ai/choose-provider";
import { DemoAiProvider } from "@/ai/demo-provider";
import { type GeminiClient, GeminiAiProvider } from "@/ai/gemini-provider";
import { UnconfiguredAiProvider } from "@/ai/unconfigured-provider";

afterEach(() => vi.unstubAllEnvs());

const KEY = "AIza-test-key-not-real";
const noClient: GeminiClient = { interactions: { create: () => Promise.reject(new Error("no network in tests")) } };

function choose() {
  const log = vi.fn<(message: string) => void>();
  const makeClient = vi.fn<(key: string) => GeminiClient>(() => noClient);
  const provider = chooseAiProvider(log, makeClient);
  return { provider, log, makeClient, logged: log.mock.calls.map(([message]) => message).join("\n") };
}

describe("chooseAiProvider", () => {
  it("has no provider when AI_PROVIDER is empty", () => {
    vi.stubEnv("AI_PROVIDER", "");
    expect(choose().provider).toBeInstanceOf(UnconfiguredAiProvider);
  });

  it("keeps the demo provider for fake", () => {
    vi.stubEnv("AI_PROVIDER", "fake");
    expect(choose().provider).toBeInstanceOf(DemoAiProvider);
  });

  it("turns on Gemini with the key and the model from the environment, without logging the key", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", KEY);
    vi.stubEnv("GEMINI_MODEL", "gemini-3.6-flash");
    const { provider, makeClient, logged } = choose();
    expect(provider).toBeInstanceOf(GeminiAiProvider);
    expect(makeClient).toHaveBeenCalledWith(KEY);
    expect(logged).toContain("gemini-3.6-flash");
    expect(logged).not.toContain(KEY);
  });

  it("gives Gemini the list of models in order and says so", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", KEY);
    vi.stubEnv("GEMINI_MODEL", "gemini-3.8-flash, gemini-helium");
    const { provider, logged } = choose();
    expect((provider as GeminiAiProvider).models).toEqual(["gemini-3.8-flash", "gemini-helium"]);
    expect(logged).toContain("modelos gemini-3.8-flash, gemini-helium");
    expect(logged).not.toContain(KEY);
  });

  it("uses gemini-3.8-flash when GEMINI_MODEL is empty", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", KEY);
    vi.stubEnv("GEMINI_MODEL", "");
    expect((choose().provider as GeminiAiProvider).models).toEqual(["gemini-3.8-flash"]);
  });

  it("falls back to no provider when gemini has no key, saying so without any value", () => {
    vi.stubEnv("AI_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "  ");
    const { provider, makeClient, logged } = choose();
    expect(provider).toBeInstanceOf(UnconfiguredAiProvider);
    expect(makeClient).not.toHaveBeenCalled();
    expect(logged).toContain("GEMINI_API_KEY está vazia");
  });

  it("warns about an unknown value and has no provider", () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    const { provider, logged } = choose();
    expect(provider).toBeInstanceOf(UnconfiguredAiProvider);
    expect(logged).toContain('AI_PROVIDER inválido: "openai"');
  });
});

import { aiProviderSetting, geminiSettings } from "@/config";
import { DemoAiProvider } from "./demo-provider";
import { sdkGeminiClient } from "./gemini-client";
import { DEFAULT_GEMINI_MODEL, type GeminiClient, GeminiAiProvider } from "./gemini-provider";
import type { AiProvider } from "./provider";
import { UnconfiguredAiProvider } from "./unconfigured-provider";

// The provider of the AI processor, from AI_PROVIDER (src/config.ts):
// - empty: UnconfiguredAiProvider (every reading goes to the manual entry);
// - "gemini": the real one, when GEMINI_API_KEY is set; without it, a clear
//   warning in the terminal (no value at all) and no provider;
// - "fake": the demo provider, for manual tests only;
// - anything else: a warning and no provider.
// The messages never carry the key or any part of it.
export function chooseAiProvider(
  log: (message: string) => void = console.log,
  makeGeminiClient: (apiKey: string) => GeminiClient = sdkGeminiClient,
): AiProvider {
  let setting;
  try {
    setting = aiProviderSetting();
  } catch (error) {
    log((error as Error).message);
    return new UnconfiguredAiProvider();
  }
  if (setting === "fake") {
    log("Leitura por IA: provedor de demonstração (AI_PROVIDER=fake), só para teste manual.");
    return new DemoAiProvider();
  }
  if (setting === "gemini") {
    const { apiKey, model } = geminiSettings();
    if (!apiKey) {
      log("Leitura por IA: AI_PROVIDER=gemini, mas GEMINI_API_KEY está vazia. A leitura fica sem provedor (cadastro manual).");
      return new UnconfiguredAiProvider();
    }
    const chosen = model ?? DEFAULT_GEMINI_MODEL;
    log(`Leitura por IA: Gemini, modelo ${chosen}.`);
    return new GeminiAiProvider(makeGeminiClient(apiKey), chosen);
  }
  return new UnconfiguredAiProvider();
}

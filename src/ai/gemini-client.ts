import { GoogleGenAI } from "@google/genai";
import type { GeminiClient } from "./gemini-provider";

// The real SDK client behind GeminiClient. Separate from the provider so the
// tests inject a fake client without loading the SDK. The key comes from the
// caller (process.env on the server) and stays inside the SDK client.
export function sdkGeminiClient(apiKey: string): GeminiClient {
  const ai = new GoogleGenAI({ apiKey });
  return {
    interactions: {
      create: (params, options) => ai.interactions.create(params, options),
    },
  };
}

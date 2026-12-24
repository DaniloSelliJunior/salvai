// Settings read from environment variables (see .env.example).

const DEFAULT_MAX_UPLOAD_MB = 20;

// Largest accepted file, in bytes. MAX_UPLOAD_MB can lower it, never raise it
// above the 20 MB the spec allows.
export function maxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_MB;
  const mb = raw === undefined || raw === "" ? DEFAULT_MAX_UPLOAD_MB : Number(raw);
  if (!Number.isFinite(mb) || mb <= 0 || mb > DEFAULT_MAX_UPLOAD_MB) {
    throw new Error(
      `MAX_UPLOAD_MB inválido: "${raw}". Use um número maior que 0 e até ${DEFAULT_MAX_UPLOAD_MB}.`,
    );
  }
  return Math.floor(mb * 1024 * 1024);
}

// Which AI provider the app uses. Empty: none yet (every reading goes to the
// manual entry). "gemini": the real one (needs GEMINI_API_KEY). "fake": the
// demo provider, ONLY for manual tests on this computer
// (src/ai/demo-provider.ts); it never calls a network.
export type AiProviderSetting = "none" | "fake" | "gemini";

export function aiProviderSetting(): AiProviderSetting {
  const raw = process.env.AI_PROVIDER?.trim() ?? "";
  if (raw === "") return "none";
  if (raw === "fake" || raw === "gemini") return raw;
  throw new Error(`AI_PROVIDER inválido: "${raw}". Deixe vazio ou use "gemini" ou "fake" (só para teste manual).`);
}

// How long the demo provider takes to answer (AI_FAKE_DELAY_MS), to try
// "Cancelar leitura" by hand and in the browser tests. Empty: its default.
export function fakeDelayMs(): number | undefined {
  const raw = process.env.AI_FAKE_DELAY_MS?.trim() ?? "";
  return /^\d+$/.test(raw) ? Number(raw) : undefined;
}

// Whether a reading has a provider to go to, for the screens. Tells only
// yes or no: the key never leaves geminiSettings().
export function aiConfigured(): boolean {
  let setting: AiProviderSetting;
  try {
    setting = aiProviderSetting();
  } catch {
    return false; // the terminal already says why (src/ai/choose-provider.ts)
  }
  return setting === "fake" || (setting === "gemini" && geminiSettings().apiKey !== null);
}

// The Gemini settings, read only on the server. The key is returned to be
// handed to the SDK client and nothing else: never log or show it.
// GEMINI_MODEL is one model or a list separated by commas, in order of
// preference ("gemini-3.8-flash,gemini-helium"). Spaces around the names are
// ignored, and empty or repeated names dropped. Empty list: the default model.
export function geminiSettings(): { apiKey: string | null; models: string[] } {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || null;
  return { apiKey, models: modelList(process.env.GEMINI_MODEL) };
}

export function modelList(raw: string | undefined): string[] {
  const names = (raw ?? "").split(",").map((name) => name.trim()).filter((name) => name !== "");
  return [...new Set(names)];
}

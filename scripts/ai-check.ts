// npm run ai:check: two REAL calls to Gemini for each flow (AGENTS.md, stage 2,
// step 11), run by hand by the author. It reads GEMINI_API_KEY and
// GEMINI_MODEL from the environment, from .env.local or from .env, in the
// same order as Next (the environment wins, then .env.local, then .env).
// It prints OK or the kind of error, with the provider's explanation of a
// refusal (cut, without the key; the files are synthetic): never the key,
// the files or the raw answer of the AI.

import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { runAiCheck } from "../src/ai/ai-check";
import { sdkGeminiClient } from "../src/ai/gemini-client";
import { DEFAULT_GEMINI_MODEL, GeminiAiProvider } from "../src/ai/gemini-provider";

for (const file of [".env.local", ".env"]) {
  if (!existsSync(file)) continue;
  for (const [name, value] of Object.entries(parseEnv(readFileSync(file, "utf8")))) {
    if (process.env[name] === undefined) process.env[name] = value;
  }
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.log("GEMINI_API_KEY está vazia. Escreva a chave no .env (ou .env.local) e rode de novo.");
    process.exitCode = 1;
    return;
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  console.log(`Conferindo o Gemini com o modelo ${model} (quatro chamadas, arquivos sintéticos)…`);
  const ok = await runAiCheck(new GeminiAiProvider(sdkGeminiClient(apiKey), model), (line) => console.log(line));
  process.exitCode = ok ? 0 : 1;
}

main().catch(() => {
  // No details: an unexpected error could carry the request.
  console.log("O conferidor parou com um erro inesperado.");
  process.exitCode = 1;
});

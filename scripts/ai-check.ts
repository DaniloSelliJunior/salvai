// npm run ai:check: two REAL calls to Gemini for each flow (docs/especificacao.md, section 11.5), run by hand by the author. It reads GEMINI_API_KEY and
// GEMINI_MODEL from the environment, from .env.local or from .env, in the
// same order as Next (the environment wins, then .env.local, then .env).
// It prints OK or the kind of error, with the provider's explanation of a
// refusal (cut, without the key; the files are synthetic): never the key,
// the files or the raw answer of the AI.

import { runAiCheck } from "../src/ai/ai-check";
import { sdkGeminiClient } from "../src/ai/gemini-client";
import { GeminiAiProvider } from "../src/ai/gemini-provider";
import { modelList } from "../src/config";
import { loadEnvFiles } from "./load-env";

loadEnvFiles();

async function main() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.log("GEMINI_API_KEY está vazia. Escreva a chave no .env (ou .env.local) e rode de novo.");
    process.exitCode = 1;
    return;
  }
  const provider = new GeminiAiProvider(sdkGeminiClient(apiKey), modelList(process.env.GEMINI_MODEL));
  const which = provider.models.length === 1 ? `o modelo ${provider.models[0]}` : `os modelos ${provider.models.join(", ")}`;
  console.log(`Conferindo o Gemini com ${which} (quatro pedidos com arquivos sintéticos; cada troca de modelo é mais uma chamada)…`);
  const ok = await runAiCheck(provider, (line) => console.log(line));
  process.exitCode = ok ? 0 : 1;
}

main().catch(() => {
  // No details: an unexpected error could carry the request.
  console.log("O conferidor parou com um erro inesperado.");
  process.exitCode = 1;
});

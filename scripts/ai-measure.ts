// npm run ai:measure (AGENTS.md, stage 2, step 13): reads the synthetic files
// of src/ai/measure-cases.ts with the provider of AI_PROVIDER and compares
// the result with the answer key. Run by hand by the author: with
// AI_PROVIDER=gemini it makes REAL calls (one per file) and spends the quota.
// Settings come from the environment, .env.local or .env (scripts/load-env.ts).
//
//   npm run ai:measure                          all the cases
//   npm run ai:measure -- --only sem-datas      one case
//   npm run ai:measure -- --regras              the text cases of "Propor regra com IA" (five calls)
//   npm run ai:measure -- --save-files pasta    also writes the files, to look at them
//
// --regras goes with --only; without it, those cases never run, so the usual
// measurement spends the same calls as before. It never prints the key; what it prints was read from synthetic files.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chooseAiProvider } from "../src/ai/choose-provider";
import { runMeasure } from "../src/ai/measure";
import { MEASURE_CASES } from "../src/ai/measure-cases";
import { RULE_CASES } from "../src/ai/measure-rules";
import { UnconfiguredAiProvider } from "../src/ai/unconfigured-provider";
import { loadEnvFiles } from "./load-env";

loadEnvFiles();

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function main() {
  const saveTo = option("--save-files");
  if (saveTo) {
    mkdirSync(saveTo, { recursive: true });
    for (const testCase of MEASURE_CASES) {
      const file = testCase.file();
      const name = `${testCase.id}.${file.mimeType === "image/png" ? "png" : "pdf"}`;
      writeFileSync(join(saveTo, name), file.bytes);
    }
    console.log(`Arquivos sintéticos gravados em ${saveTo}.`);
  }

  const provider = chooseAiProvider((message) => console.log(message));
  if (provider instanceof UnconfiguredAiProvider) {
    console.log('Nenhum provedor: escreva AI_PROVIDER=gemini (e a GEMINI_API_KEY) no .env, ou rode com AI_PROVIDER=gemini na frente do comando.');
    process.exitCode = 1;
    return;
  }
  const only = option("--only");
  const rules = process.argv.includes("--regras");
  const cases = rules ? RULE_CASES : MEASURE_CASES;
  const count = only ? 1 : cases.length;
  console.log(`Medindo a ${rules ? "proposta da regra" : "leitura"}: ${count} ${rules ? "texto" : "arquivo"}(s) sintético(s), uma chamada cada.`);
  const results = await runMeasure(provider, (line) => console.log(line), { only, cases });
  process.exitCode = results.length > 0 && results.every((result) => !result.failure) ? 0 : 1;
}

main().catch(() => {
  // No details: an unexpected error could carry the request.
  console.log("A medição parou com um erro inesperado.");
  process.exitCode = 1;
});

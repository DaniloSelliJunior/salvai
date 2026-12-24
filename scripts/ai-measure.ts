// npm run ai:measure (docs/especificacao.md, section 11.5): reads the synthetic files
// of src/ai/measure-cases.ts with the provider of AI_PROVIDER and compares
// the result with the answer key. Run by hand by the author: with
// AI_PROVIDER=gemini it makes REAL calls (one per file) and spends the quota.
// Settings come from the environment, .env.local or .env (scripts/load-env.ts).
//
//   npm run ai:measure                          all the cases
//   npm run ai:measure -- --only sem-datas      one case
//   npm run ai:measure -- --regras              the text cases of "Propor regra com IA" (five calls)
//   npm run ai:measure -- --planos-regra        plans whose rule comes with the reading (seven calls)
//   npm run ai:measure -- --planos-regra --antes  the same plans as before: only the text of the rule (seven calls)
//   npm run ai:measure -- --save-files pasta    also writes the files, to look at them
//
// --regras and --planos-regra go with --only; without them, those cases never run, so the usual
// measurement spends the same calls as before. It never prints the key; what it prints was read from synthetic files.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chooseAiProvider } from "../src/ai/choose-provider";
import { runMeasure } from "../src/ai/measure";
import { MEASURE_CASES } from "../src/ai/measure-cases";
import { PLAN_RULE_CASES, PLAN_RULE_TEXT_CASES, planRuleFile } from "../src/ai/measure-plan-rules";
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
    for (const testCase of PLAN_RULE_CASES) writeFileSync(join(saveTo, `${testCase.id}.pdf`), planRuleFile(testCase).bytes);
    console.log(`Arquivos sintéticos gravados em ${saveTo}.`);
  }

  const provider = chooseAiProvider((message) => console.log(message));
  if (provider instanceof UnconfiguredAiProvider) {
    console.log('Nenhum provedor: escreva AI_PROVIDER=gemini (e a GEMINI_API_KEY) no .env, ou rode com AI_PROVIDER=gemini na frente do comando.');
    process.exitCode = 1;
    return;
  }
  const only = option("--only");
  const has = (name: string) => process.argv.includes(name);
  const [cases, what, unit] = has("--planos-regra")
    ? has("--antes")
      ? [PLAN_RULE_TEXT_CASES, "regra do plano como era antes, só com o texto", "texto"]
      : [PLAN_RULE_CASES, "regra que vem com a leitura do plano", "arquivo"]
    : has("--regras")
      ? [RULE_CASES, "proposta da regra", "texto"]
      : [MEASURE_CASES, "leitura", "arquivo"];
  const count = only ? 1 : cases.length;
  console.log(`Medindo a ${what}: ${count} ${unit}(s) sintético(s), uma chamada cada.`);
  const results = await runMeasure(provider, (line) => console.log(line), { only, cases });
  process.exitCode = results.length > 0 && results.every((result) => !result.failure) ? 0 : 1;
}

main().catch(() => {
  // No details: an unexpected error could carry the request.
  console.log("A medição parou com um erro inesperado.");
  process.exitCode = 1;
});

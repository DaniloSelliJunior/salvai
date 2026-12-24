import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { chooseAiProvider } from "@/ai/choose-provider";
import { sharedDb } from "@/db";
import { releaseAiJobsLock } from "@/db/ai-jobs";
import { createAiProcessor } from "@/services/ai-processor";
import { createRuleProposer, setRuleProposer } from "@/services/propose-grading-rule";
import { getFileStorage } from "@/storage";

// Starts the AI processor in the background. register() must finish, so the
// loop runs without await. Changing the processor needs a restart of
// npm run dev: register() does not run again on reload (docs/especificacao.md, section 11.3).
const globalForProcessor = globalThis as unknown as {
  salvaiAiProcessor?: AbortController;
  salvaiAiProcessorWake?: () => void;
  salvaiAiProcessorCancel?: (jobId: string) => void;
};

export function startAiProcessor() {
  if (globalForProcessor.salvaiAiProcessor) return;
  const controller = new AbortController();
  globalForProcessor.salvaiAiProcessor = controller;

  void (async () => {
    let db;
    try {
      db = sharedDb();
    } catch (error) {
      // Missing migrations: the pages show the same message. No processor.
      console.error(`Processador de IA não iniciado: ${(error as Error).message}`);
      globalForProcessor.salvaiAiProcessor = undefined;
      return;
    }
    const ownerId = randomUUID();
    // Releases the lock when the server exits (Ctrl+C included), so the next
    // start takes it at once instead of waiting for it to expire. An "exit"
    // listener runs synchronously and never holds the process open. After a
    // crash, the lock expires on its own (5 minutes).
    process.once("exit", () => {
      try {
        releaseAiJobsLock(db, ownerId);
      } catch {
        // The connection may already be closed.
      }
    });
    // One provider for the readings and for "Propor regra com IA".
    const provider = chooseAiProvider((message) => console.log(message));
    setRuleProposer(createRuleProposer(provider, (message) => console.log(message)));
    const processor = createAiProcessor({
      db,
      storage: await getFileStorage(),
      provider,
      ownerId,
      now: () => Date.now(),
      sleep: (ms, signal) => delay(ms, undefined, { signal }).catch(() => undefined),
      random: Math.random,
      log: (message) => console.log(message),
    });
    // Called by src/services/ai-wake.ts when a reading is created or cancelled. Kept on
    // globalThis because the route and this file are compiled into different
    // bundles that do not share module state.
    globalForProcessor.salvaiAiProcessorWake = processor.wake;
    globalForProcessor.salvaiAiProcessorCancel = processor.cancel;
    await processor.run(controller.signal);
    globalForProcessor.salvaiAiProcessorWake = undefined;
    globalForProcessor.salvaiAiProcessorCancel = undefined;
  })().catch((error) => {
    console.error(`Processador de IA parou (${(error as Error)?.name ?? "erro"}).`);
    globalForProcessor.salvaiAiProcessor = undefined;
  });
}

import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { DemoAiProvider } from "@/ai/demo-provider";
import type { AiProvider } from "@/ai/provider";
import { UnconfiguredAiProvider } from "@/ai/unconfigured-provider";
import { aiProviderSetting } from "@/config";
import { sharedDb } from "@/db";
import { releaseAiJobsLock } from "@/db/ai-jobs";
import { createAiProcessor } from "@/services/ai-processor";
import { getFileStorage } from "@/storage";

// Starts the AI processor in the background. register() must finish, so the
// loop runs without await. Changing the processor needs a restart of
// npm run dev: register() does not run again on reload (AGENTS.md, step 1).
const globalForProcessor = globalThis as unknown as {
  salvaiAiProcessor?: AbortController;
  salvaiAiProcessorWake?: () => void;
};

// AI_PROVIDER=fake turns on the demo provider (manual tests only); a wrong
// value is said in the terminal, and the app goes on without a provider.
function chooseAiProvider(): AiProvider {
  try {
    if (aiProviderSetting() === "fake") {
      console.log("Leitura por IA: provedor de demonstração (AI_PROVIDER=fake), só para teste manual.");
      return new DemoAiProvider();
    }
  } catch (error) {
    console.error((error as Error).message);
  }
  return new UnconfiguredAiProvider();
}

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
    const processor = createAiProcessor({
      db,
      storage: await getFileStorage(),
      provider: chooseAiProvider(),
      ownerId,
      now: () => Date.now(),
      sleep: (ms, signal) => delay(ms, undefined, { signal }).catch(() => undefined),
      random: Math.random,
      log: (message) => console.log(message),
    });
    // Called by src/services/ai-wake.ts after a reading is created. Kept on
    // globalThis because the route and this file are compiled into different
    // bundles that do not share module state.
    globalForProcessor.salvaiAiProcessorWake = processor.wake;
    await processor.run(controller.signal);
    globalForProcessor.salvaiAiProcessorWake = undefined;
  })().catch((error) => {
    console.error(`Processador de IA parou (${(error as Error)?.name ?? "erro"}).`);
    globalForProcessor.salvaiAiProcessor = undefined;
  });
}

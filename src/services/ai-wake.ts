// Wakes the AI processor started by src/instrumentation-node.ts, so a reading
// just created starts at once instead of after the idle wait (up to 10 s).
// Does nothing when no processor runs in this process (another server holds
// the lock, or migrations are missing): the reading waits in the queue.
const globalForProcessor = globalThis as unknown as { salvaiAiProcessorWake?: () => void };

export function wakeAiProcessor() {
  globalForProcessor.salvaiAiProcessorWake?.();
}

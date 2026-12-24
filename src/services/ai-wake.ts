// The two things the app tells the AI processor started by
// src/instrumentation-node.ts. They do nothing when no processor runs in this
// process (another server holds the lock, or migrations are missing).
const globalForProcessor = globalThis as unknown as {
  salvaiAiProcessorWake?: () => void;
  salvaiAiProcessorCancel?: (jobId: string) => void;
};

// A reading just created starts at once instead of after the idle wait (up to
// 10 s). Without a processor here, it waits in the queue.
export function wakeAiProcessor() {
  globalForProcessor.salvaiAiProcessorWake?.();
}

// Lets go of the call of a reading just cancelled, so the next one starts.
// Without a processor here, the other one drops the answer when it comes.
export function cancelRunningReading(jobId: string) {
  globalForProcessor.salvaiAiProcessorCancel?.(jobId);
}

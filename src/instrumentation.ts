// Runs once per server start, before requests (Next.js instrumentation).
// The file is also built for the Edge runtime, so everything that needs
// Node (database, files) lives in instrumentation-node.ts, loaded only here.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAiProcessor } = await import("./instrumentation-node");
    startAiProcessor();
  }
}

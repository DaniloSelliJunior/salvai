// Back and Forward, before the Next router sees them. Chrome calls the
// popstate listeners of the window in the order they were added, so this one
// is added by src/instrumentation-client.ts, which runs before the router
// starts. The screen that wants to stop a Back sets the handler.

type Handler = (event: PopStateEvent) => void;

let handler: Handler | null = null;

export const listenBeforeRouter = () => window.addEventListener("popstate", (event) => handler?.(event), true);

// Returns what undoes it.
export function onFirstPopState(next: Handler) {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

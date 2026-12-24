import { act } from "@testing-library/react";
import { vi } from "vitest";

// The order of the app: first whoever waits for a Back in goBack() (it must
// also see the events the guard stops), then the listener
// of src/instrumentation-client.ts, and Next last (nextRouter()).
let landed: (() => void) | undefined;
window.addEventListener("popstate", () => landed?.(), true);
await import("@/instrumentation-client");

// The ways out of a screen, as the browser and Next do them, for the tests of
// the "Sair sem salvar?" question. The page under test is /tela, opened from
// /antes.
export function openFrom(before = "/antes", page = "/tela") {
  window.history.pushState(null, "", before);
  window.history.pushState(null, "", page);
}

// Next's own listener, there before any screen: it must not see a Back that
// was stopped. Returns what it saw. Chrome calls the popstate listeners of the
// window in the order they were added, capture or not; jsdom calls capture
// first, so this one is capture too.
export function nextRouter() {
  const seen: string[] = [];
  const listener = () => void seen.push(window.location.pathname);
  window.addEventListener("popstate", listener, true);
  return { seen, stop: () => window.removeEventListener("popstate", listener, true) };
}

// A link outside the screen, like the ones of the menu and of the tabs.
export function outsideLink(href: string, attributes: Record<string, string> = {}) {
  const link = document.createElement("a");
  link.href = href;
  link.textContent = href;
  for (const [name, value] of Object.entries(attributes)) link.setAttribute(name, value);
  document.body.append(link);
  return link;
}

// True when the click was stopped, so neither Next nor the browser leaves.
export async function clickLink(link: HTMLElement, init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  let stopped = false;
  const last = (e: Event) => {
    stopped = e.defaultPrevented;
    e.preventDefault(); // jsdom cannot navigate
  };
  window.addEventListener("click", last);
  await act(async () => void link.dispatchEvent(event));
  window.removeEventListener("click", last);
  return stopped;
}

// The browser moves in the history later, not during the call. Waits for the
// move itself and, when the screen stopped it, for the return, however long a
// busy computer takes: a fixed time once ended between the two.
export async function goBack() {
  const landing = () => new Promise<void>((resolve) => (landed = resolve));
  const go = vi.spyOn(window.history, "go");
  await act(async () => {
    const back = landing();
    window.history.back();
    await back;
    if (go.mock.calls.length > 0) await landing();
  });
  go.mockRestore();
  landed = undefined;
}

// Reload, close or another site: true when the browser shows its own warning.
export function browserWarns() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

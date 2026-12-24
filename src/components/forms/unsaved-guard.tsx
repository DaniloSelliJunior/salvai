"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { StayDialog } from "@/components/forms/stay-dialog";
import { onFirstPopState } from "@/lib/first-popstate";

// "Sair sem salvar?" on a screen that keeps what the student typed only in
// memory (docs/especificacao.md, sections 7.3 and 7.6). One listener on the window covers
// every link of the page (menu, tabs, "Cancelar"), so no link needs to know
// about this. Next's own suggestion, a wrapper around each <Link>, would
// have to be remembered on every new link, and does not see the Back button.

let askFirst: ((go: () => void) => void) | null = null;

// For the code that opens another screen by itself (router.push).
export function leaveUnlessUnsaved(go: () => void) {
  if (askFirst) askFirst(go);
  else go();
}

// Where the current entry is in the history of the tab; undefined in a
// browser without the Navigation API.
const historyIndex = () =>
  (window as { navigation?: { currentEntry?: { index: number } | null } }).navigation?.currentEntry?.index;

const pageOf = ({ pathname, search }: { pathname: string; search: string }) => pathname + search;

// `hasChanges` is asked only when the student tries to leave.
export function UnsavedGuard({ hasChanges }: { hasChanges: () => boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const leave = useRef<() => void>(() => undefined);
  const leaving = useRef(false); // the student already said yes
  const latest = useRef({ hasChanges, router });
  useEffect(() => {
    latest.current = { hasChanges, router };
  });

  useEffect(() => {
    // Next changes the address before the effects of the new screen run.
    const page = pageOf(window.location);
    const index = historyIndex();
    let returning = false;
    const mustAsk = () => !leaving.current && latest.current.hasChanges();
    const ask = (go: () => void) => {
      leave.current = go;
      setOpen(true);
    };

    // Before React sees the click: <Link> does nothing with a click that was
    // already prevented, and a menu still closes.
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      const inside = url.origin === window.location.origin;
      if ((inside && pageOf(url) === page) || !mustAsk()) return;
      event.preventDefault();
      ask(() => (inside ? latest.current.router.push(pageOf(url) + url.hash) : window.location.assign(url)));
    }

    // Back and Forward inside the app. The browser has already changed the
    // address and cannot be stopped: Next is kept from seeing it, and the
    // address goes back to this page.
    function onPopState(event: PopStateEvent) {
      const now = historyIndex();
      const here = pageOf(window.location) === page && (!returning || index === undefined || now === index);
      if (!returning && (here || !mustAsk())) return;
      event.stopImmediatePropagation();
      // Still away while returning: Back was pressed again before the return
      // happened. Asks for the way back from there, until it arrives.
      returning = !here;
      if (here) return;
      const steps = index === undefined || now === undefined || now === index ? -1 : now - index;
      window.history.go(-steps);
      ask(() => window.history.go(steps));
    }

    // Reload, close, another address: only the browser's own warning exists.
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (mustAsk()) event.preventDefault();
    }

    const askHere = (go: () => void) => (mustAsk() ? ask(go) : go());
    askFirst = askHere;
    window.addEventListener("click", onClick, true);
    const stopListening = onFirstPopState(onPopState);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      if (askFirst === askHere) askFirst = null;
      window.removeEventListener("click", onClick, true);
      stopListening();
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);

  return (
    <StayDialog
      open={open}
      title="Sair sem salvar?"
      description="O que você mudou nesta tela será perdido."
      stay="Continuar aqui"
      go="Sair sem salvar"
      onStay={() => setOpen(false)}
      onGo={() => {
        setOpen(false);
        leaving.current = true;
        leave.current();
      }}
    />
  );
}

const typedIn = (form: HTMLFormElement) => JSON.stringify([...new FormData(form)]);

// For a form whose fields live only in the page (not in React state): `ref`
// goes on the form, and `changed()` compares it with how it opened. Closed,
// there is nothing to lose.
export function useOpenForm() {
  const form = useRef<{ element: HTMLFormElement; opened: string } | null>(null);
  const ref = useCallback((element: HTMLFormElement | null) => {
    form.current = element && { element, opened: typedIn(element) };
  }, []);
  const changed = useCallback(() => form.current !== null && typedIn(form.current.element) !== form.current.opened, []);
  return { ref, changed };
}

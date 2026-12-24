"use client";

export const CONTENT_ID = "conteudo";

// The first stop of the keyboard in every screen: skips the menu. Only seen
// while it has the focus. The script moves the focus itself, because a plain
// "#conteudo" would add an entry to the history that Back has to undo.
export function SkipLink() {
  return (
    <a
      href={`#${CONTENT_ID}`}
      onClick={(event) => {
        event.preventDefault();
        document.getElementById(CONTENT_ID)?.focus();
      }}
      className="sr-only outline-none focus-visible:not-sr-only focus-visible:fixed focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded-[14px] focus-visible:border-2 focus-visible:border-link focus-visible:bg-surface focus-visible:px-4 focus-visible:py-2.5 focus-visible:font-display focus-visible:text-sm focus-visible:font-bold focus-visible:text-link focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      Pular para o conteúdo
    </a>
  );
}

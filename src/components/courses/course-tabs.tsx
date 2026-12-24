"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, CalendarCheck, Check, LayoutDashboard } from "lucide-react";
import { choiceStyle } from "@/components/forms/choice-style";

// Only the tabs that exist: the future ones show up when they are built
// (docs/especificacao.md, section 7.4).
const TABS = [
  { path: "", text: "Visão geral", Icon: LayoutDashboard },
  { path: "/grades", text: "Notas", Icon: Calculator },
  { path: "/attendance", text: "Presença", Icon: CalendarCheck },
];

// The tabs of a course: each one is a route, so they are links. A Client
// Component because the layout does not render again between tabs, and only
// the browser knows the current path. On a phone the bar scrolls sideways
// inside itself; the padding leaves room for the focus ring.
export function CourseTabs({ courseHref }: { courseHref: string }) {
  const pathname = usePathname();
  const bar = useRef<HTMLElement>(null);

  // Brings the current tab into sight without moving the page.
  useEffect(() => {
    const nav = bar.current;
    const current = nav?.querySelector<HTMLElement>("[aria-current]");
    if (!nav || !current) return;
    const outer = nav.getBoundingClientRect();
    const inner = current.getBoundingClientRect();
    if (inner.right > outer.right) nav.scrollLeft += inner.right - outer.right + 24;
    else if (inner.left < outer.left) nav.scrollLeft -= outer.left - inner.left + 24;
  }, [pathname]);

  return (
    <div className="mx-auto w-full max-w-6xl pt-5 md:px-4">
      <nav ref={bar} aria-label="Abas da disciplina" className="relative flex gap-2 overflow-x-auto px-6 py-1">
        {TABS.map(({ path, text, Icon }) => {
          const href = `${courseHref}${path}`;
          // A page inside a tab (the rule editor, in "Notas") keeps it current.
          const current = pathname === href || (path !== "" && pathname.startsWith(`${href}/`));
          return (
            <Link
              key={text}
              href={href}
              aria-current={pathname === href ? "page" : current ? "true" : undefined}
              className={choiceStyle(current, "h-11 shrink-0 gap-2 px-4 whitespace-nowrap")}
            >
              {current ? <Check className="size-[18px]" aria-hidden /> : <Icon className="size-[18px]" aria-hidden />}
              {text}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

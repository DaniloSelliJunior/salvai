import Link from "next/link";
import { CalendarRange, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { CalendarView } from "@/domain/calendar-views";
import { calendarHref } from "@/lib/calendar-href";
import { cn } from "@/lib/utils";

// Week and Month as a segmented control (active one white with a graphite
// border and step), previous, next and "Hoje", and the period title. All
// links: the view and the date live in the URL.
export function CalendarToolbar({
  termId,
  view,
  date,
  today,
  label,
  isCurrent,
  previous,
  next,
}: {
  termId: string;
  view: CalendarView;
  date: string;
  today: string;
  label: string;
  isCurrent: boolean; // the period contains today
  previous: string;
  next: string;
}) {
  const tab = (target: CalendarView, text: string, Icon: typeof CalendarDays) => (
    <Link
      href={calendarHref(termId, target, date)}
      aria-current={view === target ? "page" : undefined}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-[10px] border-2 px-4 text-sm font-semibold",
        view === target
          ? "border-graphite border-b-4 bg-surface text-foreground"
          : "border-transparent text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-[18px]" aria-hidden />
      {text}
    </Link>
  );
  const before = view === "week" ? "Semana anterior" : "Mês anterior";
  const after = view === "week" ? "Próxima semana" : "Próximo mês";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Visão do calendário" className="inline-flex gap-1 rounded-[14px] border-2 border-border bg-muted p-1">
        {tab("week", "Semana", CalendarRange)}
        {tab("month", "Mês", CalendarDays)}
      </nav>
      <div className="flex items-center gap-2">
        <Link
          href={calendarHref(termId, view, previous)}
          className={cn(buttonVariants({ variant: "outline" }), "size-11 p-0")}
          title={before}
        >
          <ChevronLeft aria-hidden />
          <span className="sr-only">{before}</span>
        </Link>
        <h2 className="min-w-36 text-center font-display text-base font-extrabold tabular-nums" aria-live="polite">
          {label}
          {isCurrent && view === "week" && (
            <span className="block font-sans text-xs font-bold text-link">Esta semana</span>
          )}
        </h2>
        <Link
          href={calendarHref(termId, view, next)}
          className={cn(buttonVariants({ variant: "outline" }), "size-11 p-0")}
          title={after}
        >
          <ChevronRight aria-hidden />
          <span className="sr-only">{after}</span>
        </Link>
        <Link href={calendarHref(termId, view, today)} className={cn(buttonVariants({ variant: "outline" }))}>
          Hoje
        </Link>
      </div>
    </div>
  );
}

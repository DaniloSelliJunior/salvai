import { cn } from "@/lib/utils";

// One option of a group where a single one is chosen (attendance mark, week
// or month, what to do with a file): white with a firm border, or blue when
// chosen (docs/especificacao.md, section 16). The caller adds the Check icon to the
// chosen one, so the color never says it alone.
export function choiceStyle(chosen: boolean, className?: string) {
  return cn(
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-b-4 px-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 active:translate-y-0.5 active:border-b-2",
    chosen
      ? "border-link border-b-link bg-link-soft text-link"
      : "border-border-strong border-b-control-edge bg-background text-foreground hover:bg-muted",
    className,
  );
}

import Link from "next/link";
import { Plus } from "lucide-react";
import { Toni } from "@/components/brand/toni";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Empty list: Toni, a short title, what to do next and, when there is one,
// the button that does it. Dashed border: "this space is waiting for you".
// `compact` drops Toni and shrinks the box, for the smaller sections of a page
// (schedule, assessments, holidays), so one screen does not show three Tonis.
export function EmptyState({
  title,
  description,
  action,
  compact = false,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  compact?: boolean;
}) {
  if (compact) {
    return (
      <div className="grid gap-1 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-5">
        <p className="font-display text-base font-extrabold">{title}</p>
        {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-10 text-center sm:flex-row sm:gap-8 sm:px-10 sm:text-left">
      <Toni size={128} />
      <div className="grid justify-items-center gap-1.5 sm:justify-items-start">
        <p className="font-display text-lg font-extrabold">{title}</p>
        {description && <p className="max-w-md text-[15px] text-muted-foreground">{description}</p>}
        {action && (
          <Link href={action.href} className={cn(buttonVariants({ variant: "outline" }), "mt-3")}>
            <Plus />
            {action.label}
          </Link>
        )}
      </div>
    </div>
  );
}

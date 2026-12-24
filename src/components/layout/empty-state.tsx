import Link from "next/link";
import { Plus } from "lucide-react";
import { Toni, type ToniPose } from "@/components/brand/toni";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Empty list: Toni, a short title, what to do next and, when there is one,
// the button that does it. Dashed border: "this space is waiting for you".
// `pose`: "apontando" when there is something to do here (the default),
// "estudando" for files. `compact` drops Toni and shrinks the box, for the
// smaller sections of a page (schedule, assessments, holidays) and wherever
// the screen already shows a Toni: one per screen (docs/especificacao.md, section 16).
export function EmptyState({
  title,
  description,
  action,
  button,
  compact = false,
  pose = "apontando",
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  button?: React.ReactNode; // instead of `action`, when it opens a dialog or there is more than one
  compact?: boolean;
  pose?: ToniPose;
}) {
  if (compact) {
    return (
      <div className="grid gap-1 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-5">
        <p className="font-display text-base font-extrabold">{title}</p>
        {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
        {action && (
          <Link href={action.href} className={cn(buttonVariants({ variant: "outline" }), "mt-2 justify-self-start")}>
            <Plus />
            {action.label}
          </Link>
        )}
        {button && <div className="mt-2">{button}</div>}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-border-strong px-6 py-10 text-center sm:flex-row sm:gap-8 sm:px-10 sm:text-left">
      <Toni pose={pose} size={140} phoneSize={110} />
      <div className="grid justify-items-center gap-1.5 sm:justify-items-start">
        <p className="font-display text-lg font-extrabold">{title}</p>
        {description && <p className="max-w-md text-[15px] text-muted-foreground">{description}</p>}
        {action && (
          <Link href={action.href} className={cn(buttonVariants({ variant: "outline" }), "mt-3")}>
            <Plus />
            {action.label}
          </Link>
        )}
        {button && <div className="mt-3">{button}</div>}
      </div>
    </div>
  );
}

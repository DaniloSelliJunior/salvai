import { cn } from "@/lib/utils";

// Full class names, so Tailwind finds them when scanning the code.
const DOT_COLORS = ["bg-disc-1", "bg-disc-2", "bg-disc-3", "bg-disc-4"];

// The color of a course is its position in the term (oldest first), in a
// rotation of four.
export function CourseDot({ position, className }: { position: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", DOT_COLORS[position % DOT_COLORS.length], className)}
    />
  );
}

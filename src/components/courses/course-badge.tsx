import { courseInitials } from "@/domain/course-initials";
import { cn } from "@/lib/utils";

// Full class names, so Tailwind finds them when scanning the code.
// Six colors, none green, terracotta or yellow (they mean something else).
const COLORS = [
  "bg-disc-1 border-disc-1-edge",
  "bg-disc-2 border-disc-2-edge",
  "bg-disc-3 border-disc-3-edge",
  "bg-disc-4 border-disc-4-edge",
  "bg-disc-5 border-disc-5-edge",
  "bg-disc-6 border-disc-6-edge",
];

// Light block in the course color (a lesson in the calendar table): tinted
// fill, border and step in the course color, text in its dark tone.
const TONES = [
  "bg-disc-1/10 border-disc-1/35 border-b-disc-1 text-disc-1-edge",
  "bg-disc-2/10 border-disc-2/35 border-b-disc-2 text-disc-2-edge",
  "bg-disc-3/10 border-disc-3/35 border-b-disc-3 text-disc-3-edge",
  "bg-disc-4/10 border-disc-4/35 border-b-disc-4 text-disc-4-edge",
  "bg-disc-5/10 border-disc-5/35 border-b-disc-5 text-disc-5-edge",
  "bg-disc-6/10 border-disc-6/35 border-b-disc-6 text-disc-6-edge",
];

// Exam or assignment in the calendar: the same light fill, but the whole
// border in the course color, so it stands out from a lesson.
const TAGS = [
  "bg-disc-1/10 border-disc-1 text-disc-1-edge",
  "bg-disc-2/10 border-disc-2 text-disc-2-edge",
  "bg-disc-3/10 border-disc-3 text-disc-3-edge",
  "bg-disc-4/10 border-disc-4 text-disc-4-edge",
  "bg-disc-5/10 border-disc-5 text-disc-5-edge",
  "bg-disc-6/10 border-disc-6 text-disc-6-edge",
];

export const courseTone = (position: number) => TONES[position % TONES.length];
export const courseTag = (position: number) => TAGS[position % TAGS.length];

const SIZES = {
  xs: "size-5 rounded-[6px] border-b-2",
  sm: "size-9 rounded-[11px] border-b-[3px]",
  md: "size-12 rounded-[14px] border-b-4",
  lg: "size-16 rounded-[18px] border-b-[5px]",
};

// Four letters ("AOC2") need a smaller font to fit the tile.
const TEXT = {
  xs: ["text-[8px]", "text-[6px]"],
  sm: ["text-xs", "text-[10px]"],
  md: ["text-sm", "text-xs"],
  lg: ["text-lg", "text-base"],
};

// Colored tile with the course initials ("PAA"). The color is the course
// position in the term (oldest first), in a rotation of six; the initials
// tell courses apart even when two colors look alike.
export function CourseBadge({
  name,
  position,
  size = "sm",
  className,
}: {
  name: string;
  position: number;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const initials = courseInitials(name);
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center font-display font-extrabold tracking-tight text-on-solid",
        COLORS[position % COLORS.length],
        SIZES[size],
        TEXT[size][initials.length >= 4 ? 1 : 0],
        className,
      )}
    >
      {initials}
    </span>
  );
}

import Link from "next/link";
import { ChevronRight, FileText, Plus, UserRound } from "lucide-react";
import { CourseBadge } from "@/components/courses/course-badge";
import { pluralize } from "@/lib/format";

const CARD =
  "group flex h-full flex-col gap-4 rounded-[20px] border-2 border-b-[5px] border-border bg-card p-5 outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0.5 active:border-b-2";

// One course on the term page: colored badge, name, professor, file count.
export function CourseCard({
  href,
  name,
  professor,
  position,
  materialCount,
}: {
  href: string;
  name: string;
  professor: string | null;
  position: number;
  materialCount: number;
}) {
  return (
    <Link href={href} className={CARD}>
      <div className="flex items-start gap-4">
        <CourseBadge name={name} position={position} size="md" />
        <div className="min-w-0 flex-1">
          <p className="font-display text-[17px] leading-snug font-extrabold">{name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <UserRound className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{professor ?? "Professor não informado"}</span>
          </p>
        </div>
      </div>
      <div className="mt-auto flex items-center justify-between border-t-2 border-border pt-3 text-sm font-semibold text-muted-foreground">
        <span className="flex items-center gap-1.5 tabular-nums">
          <FileText className="size-4" aria-hidden />
          {pluralize(materialCount, "arquivo", "arquivos")}
        </span>
        <ChevronRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
    </Link>
  );
}

// Last tile of the grid: dashed, like "+ Disciplina" in the menu.
export function NewCourseCard({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-36 flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-border-strong p-5 font-display text-[15px] font-bold text-muted-foreground outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-muted">
        <Plus className="size-5" aria-hidden />
      </span>
      Nova disciplina
    </Link>
  );
}

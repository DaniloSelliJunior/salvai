"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Check, ChevronsUpDown, House, Plus } from "lucide-react";
import { CourseBadge } from "@/components/courses/course-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

type TermOption = { id: string; name: string };
type CourseOption = { id: string; name: string };

// Menu items in the Duolingo style: tall, rounded, with an icon tile. The
// active item gets the light blue box with a blue border (blue = "where you
// are", the same family as links and focus). Yellow stays on the main button.
const NAV_ITEM =
  "h-auto min-h-12 gap-3 rounded-[14px] border-2 border-transparent px-2.5 py-1.5 font-display text-[15px] font-bold hover:bg-muted data-active:border-link-edge data-active:bg-link-soft data-active:text-link data-active:font-bold data-active:hover:bg-link-soft";

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground [&_svg]:size-[18px]!">
      {children}
    </span>
  );
}

export function AppSidebar({
  terms,
  currentTerm,
  courses,
}: {
  terms: TermOption[];
  currentTerm: TermOption | undefined;
  courses: CourseOption[];
}) {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarHeader className="gap-5 px-4 pt-7">
        <Link href="/" aria-label="salvaí, início" className="ml-2 w-fit">
          <Image
            src="/brand/logo/salvai-horizontal.svg"
            alt="salvaí"
            width={140}
            height={47}
            priority
          />
        </Link>
        <TermSwitcher terms={terms} currentTerm={currentTerm} />
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {/* "Hoje" and "Calendário" come in later stages. */}
              <SidebarMenuItem>
                <SidebarMenuButton disabled className={NAV_ITEM}>
                  <IconTile>
                    <House />
                  </IconTile>
                  <span>Hoje</span>
                  <span className="ml-auto font-sans text-xs font-medium text-muted-foreground">
                    em breve
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton disabled className={NAV_ITEM}>
                  <IconTile>
                    <CalendarDays />
                  </IconTile>
                  <span>Calendário</span>
                  <span className="ml-auto font-sans text-xs font-medium text-muted-foreground">
                    em breve
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {currentTerm && (
          <SidebarGroup>
            <SidebarGroupLabel className="px-2.5 font-display text-[13px] font-bold text-muted-foreground">
              Disciplinas · {currentTerm.name}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1">
                {courses.map((course, position) => {
                  const href = `/terms/${currentTerm.id}/courses/${course.id}`;
                  return (
                    <SidebarMenuItem key={course.id}>
                      <SidebarMenuButton
                        isActive={pathname === href}
                        className={cn(NAV_ITEM, "font-sans text-sm font-semibold")}
                        render={<Link href={href} title={course.name} />}
                      >
                        <CourseBadge name={course.name} position={position} />
                        {/* The button truncates its last span to one line; the
                            inner span allows two lines before cutting. */}
                        <span>
                          <span className="line-clamp-2 whitespace-normal leading-snug">
                            {course.name}
                          </span>
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === `/terms/${currentTerm.id}/courses/new`}
                    className="mt-1.5 h-12 justify-center gap-2 rounded-[14px] border-2 border-dashed border-border-strong font-display text-sm font-bold text-muted-foreground hover:bg-muted data-active:border-link-edge data-active:bg-link-soft data-active:text-link"
                    render={<Link href={`/terms/${currentTerm.id}/courses/new`} />}
                  >
                    <Plus />
                    <span>Disciplina</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
    </Sidebar>
  );
}

function TermSwitcher({
  terms,
  currentTerm,
}: {
  terms: TermOption[];
  currentTerm: TermOption | undefined;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size="lg"
            className="h-14 rounded-[14px] border-2 border-b-4 border-border-strong bg-background px-3.5 hover:bg-muted"
          >
            <span className="flex flex-col gap-0.5 leading-tight">
              <span className="text-xs text-muted-foreground">Semestre</span>
              <span className="font-display text-base font-extrabold tabular-nums">
                {currentTerm?.name ?? "Nenhum ainda"}
              </span>
            </span>
            <ChevronsUpDown className="ml-auto text-muted-foreground" />
          </SidebarMenuButton>
        }
      />
      <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-56">
        {terms.map((term) => (
          <DropdownMenuItem key={term.id} render={<Link href={`/terms/${term.id}`} />}>
            <span>Semestre {term.name}</span>
            {term.id === currentTerm?.id && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        {terms.length > 0 && <DropdownMenuSeparator />}
        <DropdownMenuItem render={<Link href="/terms/new" />}>
          <Plus />
          <span>Novo semestre</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

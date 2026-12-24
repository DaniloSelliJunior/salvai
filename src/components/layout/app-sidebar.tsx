"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, Check, ChevronsUpDown, House, Plus } from "lucide-react";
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

// Graphite menu (version C), items with the stepped style: tall, rounded, with an
// icon tile. The active item is a light box with a yellow border: on the dark
// menu, yellow is the "you are here" marker (docs/especificacao.md, section 16).
const NAV_ITEM =
  "h-auto min-h-12 gap-3 rounded-[14px] border-2 border-transparent px-2.5 py-1.5 font-display text-[15px] font-bold text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-active:border-sidebar-primary data-active:bg-sidebar-accent data-active:font-bold data-active:text-sidebar-accent-foreground data-active:hover:bg-sidebar-accent";

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-sidebar-accent text-sidebar-muted [&_svg]:size-[18px]!">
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
  // The yellow border, for a screen reader: this page, or one inside it.
  const currentPage = (href: string) =>
    pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "true" : undefined;

  return (
    <Sidebar>
      <nav aria-label="Menu" className="flex min-h-0 w-full flex-1 flex-col">
        <SidebarHeader className="gap-5 px-4 pt-7">
          <Link href="/" aria-label="salvaí, início" className="ml-2 w-fit">
            <Image
              src="/brand/logo/salvai-horizontal-escuro.svg"
              alt="salvaí"
              width={150}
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
                {/* "Hoje" comes in a later stage. */}
                <SidebarMenuItem>
                  <SidebarMenuButton disabled className={cn(NAV_ITEM, "text-sidebar-muted disabled:opacity-100")}>
                    <IconTile>
                      <House />
                    </IconTile>
                    <span>Hoje</span>
                    <span className="ml-auto font-sans text-xs font-medium text-sidebar-muted">
                      em breve
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  {currentTerm ? (
                    <SidebarMenuButton
                      isActive={pathname === `/terms/${currentTerm.id}/calendar`}
                      className={NAV_ITEM}
                      render={<Link href={`/terms/${currentTerm.id}/calendar`} aria-current={currentPage(`/terms/${currentTerm.id}/calendar`)} />}
                    >
                      <IconTile>
                        <CalendarDays />
                      </IconTile>
                      <span>Calendário</span>
                    </SidebarMenuButton>
                  ) : (
                    // Without a term there is no calendar to open.
                    <SidebarMenuButton disabled className={cn(NAV_ITEM, "text-sidebar-muted disabled:opacity-100")}>
                      <IconTile>
                        <CalendarDays />
                      </IconTile>
                      <span>Calendário</span>
                    </SidebarMenuButton>
                  )}
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {currentTerm && (
            <SidebarGroup>
              <SidebarGroupLabel className="gap-1.5 px-2.5 font-display text-[13px] font-bold text-sidebar-muted">
                <BookOpen aria-hidden />
                Disciplinas · {currentTerm.name}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {courses.map((course, position) => {
                    const href = `/terms/${currentTerm.id}/courses/${course.id}`;
                    return (
                      <SidebarMenuItem key={course.id}>
                        <SidebarMenuButton
                          isActive={pathname === href || pathname.startsWith(`${href}/`)}
                          className={cn(NAV_ITEM, "font-sans text-sm font-semibold")}
                          render={<Link href={href} title={course.name} aria-current={currentPage(href)} />}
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
                      className="mt-1.5 h-12 justify-center gap-2 rounded-[14px] border-2 border-dashed border-sidebar-border font-display text-sm font-bold text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-active:border-solid data-active:border-sidebar-primary data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground"
                      render={<Link href={`/terms/${currentTerm.id}/courses/new`} aria-current={currentPage(`/terms/${currentTerm.id}/courses/new`)} />}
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
      </nav>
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
            className="h-14 rounded-[14px] border-2 border-b-4 border-sidebar-border bg-sidebar-accent px-3.5 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:brightness-125"
          >
            <span className="flex flex-col gap-0.5 leading-tight">
              <span className="text-xs text-sidebar-foreground">Semestre</span>
              <span className="font-display text-base font-extrabold tabular-nums">
                {currentTerm?.name ?? "Nenhum ainda"}
              </span>
            </span>
            <ChevronsUpDown className="ml-auto text-sidebar-muted" />
          </SidebarMenuButton>
        }
      />
      <DropdownMenuContent align="start" className="w-(--anchor-width) min-w-56">
        {terms.map((term) => (
          <DropdownMenuItem key={term.id} render={<Link href={`/terms/${term.id}`} aria-current={term.id === currentTerm?.id ? "true" : undefined} />}>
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

"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Check, ChevronsUpDown, House, Plus } from "lucide-react";
import { CourseDot } from "@/components/courses/course-dot";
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

type TermOption = { id: string; name: string };
type CourseOption = { id: string; name: string };

// Active menu item: a 4 px yellow rail on the left edge, no background. The
// yellow never fills the item nor colors its text (AGENTS.md, section 16).
// The rail sits inside the button because the button clips its overflow.
const ACTIVE_RAIL =
  "relative data-active:bg-transparent data-active:hover:bg-sidebar-accent data-active:before:absolute data-active:before:left-0 data-active:before:inset-y-1.5 data-active:before:w-1 data-active:before:rounded-full data-active:before:bg-sidebar-primary";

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
      <SidebarHeader className="gap-4 px-4 pt-5">
        <Link href="/" aria-label="salvaí, início">
          <Image
            src="/brand/logo/salvai-horizontal.svg"
            alt="salvaí"
            width={131}
            height={44}
            priority
          />
        </Link>
        <TermSwitcher terms={terms} currentTerm={currentTerm} />
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {/* "Hoje" and "Calendário" come in later stages. */}
              <SidebarMenuItem>
                <SidebarMenuButton disabled>
                  <House />
                  <span>Hoje</span>
                  <span className="ml-auto text-xs text-muted-foreground">em breve</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton disabled>
                  <CalendarDays />
                  <span>Calendário</span>
                  <span className="ml-auto text-xs text-muted-foreground">em breve</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {currentTerm && (
          <SidebarGroup>
            <SidebarGroupLabel>Disciplinas</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {courses.map((course, position) => {
                  const href = `/terms/${currentTerm.id}/courses/${course.id}`;
                  return (
                    <SidebarMenuItem key={course.id}>
                      <SidebarMenuButton
                        isActive={pathname === href}
                        className={ACTIVE_RAIL}
                        render={<Link href={href} />}
                      >
                        <CourseDot position={position} />
                        <span>{course.name}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={pathname === `/terms/${currentTerm.id}/courses/new`}
                    className={`${ACTIVE_RAIL} text-muted-foreground`}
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
          <SidebarMenuButton size="lg" variant="outline" className="px-3">
            <span className="flex flex-col gap-0.5 leading-tight">
              <span className="text-xs text-muted-foreground">Semestre</span>
              <span className="font-medium">{currentTerm?.name ?? "Nenhum ainda"}</span>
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

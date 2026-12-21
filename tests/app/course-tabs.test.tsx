// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseAttendancePage from "@/app/terms/[termId]/courses/[courseId]/attendance/page";
import CourseGradesPage from "@/app/terms/[termId]/courses/[courseId]/grades/page";
import GradingRulePage from "@/app/terms/[termId]/courses/[courseId]/grades/rule/page";
import CourseLayout from "@/app/terms/[termId]/courses/[courseId]/layout";
import CoursePage from "@/app/terms/[termId]/courses/[courseId]/page";
import type { Db } from "@/db/open";
import { users } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

// The routes of a course, as Next.js calls them: layout around page.
const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "", pathname: "" }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  getCurrentUser: async () => ({ id: shared.userId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  usePathname: () => shared.pathname,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

// The menu button of the header needs the whole menu around it.
vi.mock("@/components/ui/sidebar", () => ({ SidebarTrigger: () => null }));

let ctx: ReturnType<typeof createTestDb>;
let s: ReturnType<typeof seed>;
beforeEach(() => {
  ctx = createTestDb();
  s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
});
afterEach(() => {
  cleanup();
  ctx.cleanup();
});

const ROUTES = [
  { tab: "Visão geral", path: "", Page: CoursePage },
  { tab: "Notas", path: "/grades", Page: CourseGradesPage },
  { tab: "Notas", path: "/grades/rule", Page: GradingRulePage },
  { tab: "Presença", path: "/attendance", Page: CourseAttendancePage },
];

const props = (termId: string, courseId: string) => ({
  params: Promise.resolve({ termId, courseId }),
  searchParams: Promise.resolve({}),
});

describe.each(ROUTES)("$tab $path", ({ tab, path, Page }) => {
  it("answers inside the shared header, with its tab as the current one", async () => {
    const term = s.term();
    const course = s.course(term.id);
    const href = `/terms/${term.id}/courses/${course.id}`;
    shared.pathname = `${href}${path}`;
    render(await CourseLayout({ ...props(term.id, course.id), children: await Page(props(term.id, course.id)) }));

    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Cálculo"]);
    const links = within(screen.getByRole("navigation", { name: "Abas da disciplina" })).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Visão geral", href],
      ["Notas", `${href}/grades`],
      ["Presença", `${href}/attendance`],
    ]);
    expect(links.filter((link) => link.hasAttribute("aria-current")).map((link) => [link.textContent, link.getAttribute("aria-current")])).toEqual([
      [tab, path === "/grades/rule" ? "true" : "page"], // "true": a page inside the tab
    ]);
    // Only the "Presença" tab lists every lesson.
    expect(screen.queryByText(/Nenhuma aula ainda/) !== null).toBe(tab === "Presença");
  });

  it("a course of another term, of another user or unknown is a 404, in the page and in the layout", async () => {
    const term = s.term();
    const other = s.term("2027/1", "2027-02-01", "2027-06-30");
    const course = s.course(term.id);
    const refused = async (termId: string, courseId: string) => {
      await expect(Page(props(termId, courseId))).rejects.toThrow("404");
      await expect(CourseLayout({ ...props(termId, courseId), children: null })).rejects.toThrow("404");
    };
    await refused(other.id, course.id);
    await refused(term.id, crypto.randomUUID());
    await refused(term.id, "x");
    shared.userId = ctx.db.insert(users).values({ name: "Colega" }).returning().get().id;
    await refused(term.id, course.id);
  });
});

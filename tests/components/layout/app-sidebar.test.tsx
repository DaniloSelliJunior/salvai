// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { CONTENT_ID, SkipLink } from "@/components/layout/skip-link";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

const at = vi.hoisted(() => ({ path: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));
beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(cleanup);

function show(path: string) {
  at.path = path;
  const term = { id: "t1", name: "2026/2" };
  const courses = [
    { id: "c1", name: "Cálculo" },
    { id: "c2", name: "Física" },
  ];
  render(
    <SidebarProvider>
      <SkipLink />
      <AppSidebar terms={[term]} currentTerm={term} courses={courses} />
      <SidebarInset id={CONTENT_ID} tabIndex={-1}>
        conteúdo
      </SidebarInset>
    </SidebarProvider>,
  );
}
const current = () =>
  within(screen.getByRole("navigation", { name: "Menu" }))
    .getAllByRole("link")
    .filter((link) => link.hasAttribute("aria-current"))
    .map((link) => [link.getAttribute("href"), link.getAttribute("aria-current")]);

it("the menu is a navigation region that says where the student is", () => {
  show("/terms/t1/courses/c1");
  expect(current()).toEqual([["/terms/t1/courses/c1", "page"]]);
  cleanup();
  show("/terms/t1/courses/c1/grades");
  expect(current()).toEqual([["/terms/t1/courses/c1", "true"]]);
  cleanup();
  show("/terms/t1/calendar");
  expect(current()).toEqual([["/terms/t1/calendar", "page"]]);
});

it("the first link skips the menu, without a new entry in the history", () => {
  show("/terms/t1/calendar");
  const before = history.length;
  const skip = screen.getAllByRole("link")[0];
  expect(skip.textContent).toBe("Pular para o conteúdo");
  fireEvent.click(skip);
  expect(document.activeElement).toBe(screen.getByRole("main"));
  expect([history.length, location.hash]).toEqual([before, ""]);
});

// @vitest-environment jsdom
import { eq } from "drizzle-orm";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CoursePage from "@/app/terms/[termId]/courses/[courseId]/page";
import { createAssessment, createScheduleSlot } from "@/db/calendar";
import type { Db } from "@/db/open";
import { assessments, courses, lessons } from "@/db/schema";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "" }));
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
  useRouter: () => ({ refresh: vi.fn() }),
}));

let ctx: ReturnType<typeof createTestDb>;
let term: ReturnType<ReturnType<typeof seed>["term"]>;
let course: ReturnType<ReturnType<typeof seed>["course"]>;
let href: string;
beforeEach(() => {
  // Monday, 14/09/2026.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 8, 14, 10, 0) });
  ctx = createTestDb();
  const s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
  term = s.term();
  course = s.course(term.id);
  href = `/terms/${term.id}/courses/${course.id}`;
});
afterEach(() => {
  cleanup();
  ctx.cleanup();
  vi.useRealTimers();
});

const show = async (query: Record<string, string> = {}) =>
  render(
    await CoursePage({
      params: Promise.resolve({ termId: term.id, courseId: course.id }),
      searchParams: Promise.resolve(query),
    }),
  );
const slot = (weekday: number, startTime: string, endTime: string) =>
  createScheduleSlot(ctx.db, course, { weekday, startTime, endTime, location: null, validFrom: null, validUntil: null });
const assess = (name: string, date: string | null, weight: number | null = 0.3) =>
  createAssessment(ctx.db, course, { name, kind: "exam", date, weight });
const region = (name: string) => screen.getByRole("region", { name });
const settings = (values: Partial<typeof courses.$inferInsert>) =>
  ctx.db.update(courses).set(values).where(eq(courses.id, course.id)).run();

describe("Aula de hoje", () => {
  it("no lesson today: says so and shows the next one", async () => {
    slot(3, "14:00", "16:00"); // Wednesdays
    await show();
    const card = region("Aula de hoje");
    expect(card.textContent).toContain("Sem aula hoje.");
    expect(card.textContent).toContain("Próxima aula: 16/09, quarta, 14:00–16:00.");
    expect(within(card).queryByRole("button")).toBeNull();
  });

  it("without a schedule there is no next lesson either", async () => {
    await show();
    expect(region("Aula de hoje").textContent).not.toContain("Próxima aula");
  });

  it("one lesson: its time, the badge, the four marks, and the earlier ones without a mark", async () => {
    slot(1, "08:00", "12:00");
    await show();
    const card = region("Aula de hoje");
    expect(card.textContent).toContain("14/09, segunda");
    expect(card.textContent).toContain("08:00–12:00 · 4 h");
    expect(within(card).getByText("Falta marcar")).toBeTruthy();
    expect(within(card).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Fui",
      "Faltei",
      "Faltei parte",
      "Não teve aula",
    ]);
    // 10, 17, 24, 31/08 and 07/09: today is not one of them.
    expect(card.textContent).toContain("5 aulas anteriores sem marca. Elas não contam como falta.");
    expect(within(card).getByRole("link", { name: "Marcar na aba Presença" }).getAttribute("href")).toBe(`${href}/attendance`);
  });

  it("the mark of today is saved, and 'Faltei parte' asks for the hours", async () => {
    slot(1, "08:00", "12:00");
    await show();
    const today = () => ctx.db.select().from(lessons).where(eq(lessons.date, "2026-09-14")).get();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Marcar presença em 14/09, segunda" })));
    expect(today()?.attendance).toBe("attended");

    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Marcar falta em parte da aula de 14/09, segunda" })));
    fireEvent.change(screen.getByLabelText("Quantas horas você faltou em 14/09?"), { target: { value: "2" } });
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(today()).toMatchObject({ attendance: "partial", absenceHours: 2 });
  });

  it("two lessons: each one with its own marks, told apart by the time", async () => {
    slot(1, "14:00", "16:00");
    slot(1, "08:00", "12:00");
    await show();
    const groups = within(region("Aula de hoje")).getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("aria-label"))).toEqual([
      "Presença em 14/09, segunda, 08:00",
      "Presença em 14/09, segunda, 14:00",
    ]);
  });

  it("one earlier lesson without a mark, and none", async () => {
    slot(1, "08:00", "12:00");
    ctx.db.update(lessons).set({ attendance: "attended" }).run();
    ctx.db.update(lessons).set({ attendance: null }).where(eq(lessons.date, "2026-09-07")).run();
    await show();
    expect(region("Aula de hoje").textContent).toContain("1 aula anterior sem marca. Ela não conta como falta.");
    cleanup();
    ctx.db.update(lessons).set({ attendance: "attended" }).run();
    await show();
    expect(region("Aula de hoje").textContent).not.toContain("sem marca");
  });
});

describe("Média", () => {
  it("without grades", async () => {
    await show();
    expect(region("Média").textContent).toContain("Ainda sem notas");
    expect(within(region("Média")).getByRole("link", { name: "Ver notas" }).getAttribute("href")).toBe(`${href}/grades`);
    cleanup();
    assess("P1", null);
    await show();
    expect(region("Média").textContent).toContain("Ainda sem notas");
  });

  it("with grades: average, points, situation and what is needed", async () => {
    assess("P1", null, 0.5);
    assess("P2", null, 0.5);
    ctx.db.update(assessments).set({ grade: 6.5 }).where(eq(assessments.name, "P1")).run();
    await show();
    const text = region("Média").textContent;
    expect(text).toContain("Média parcial (só o que já tem nota)6,5");
    expect(text).toContain("Já vale 3,25 pontos de 10 · falta P2");
    expect(text).toContain("Em andamento");
    expect(text).toContain("você precisa de 5,5.");
  });

  it("grades without any weight: there is no average, and it says why", async () => {
    assess("P1", null, null);
    ctx.db.update(assessments).set({ grade: 8 }).run();
    await show();
    expect(region("Média").textContent).toContain("Ainda sem médiaNenhuma avaliação tem peso.");
  });
});

describe("Presença", () => {
  it.each([
    [{}, "Falta a carga horária da disciplina. Falta a presença mínima."],
    [{ minimumAttendance: 0.75 }, "Falta a carga horária da disciplina."],
    [{ workloadHours: 60 }, "Falta a presença mínima."],
  ])("unknown with %j: says what is missing, with the link", async (values, text) => {
    if (Object.keys(values).length > 0) settings(values);
    await show();
    expect(region("Presença").textContent).toBe(`Presença${text}Ver presença`);
    expect(within(region("Presença")).getByRole("link").getAttribute("href")).toBe(`${href}/attendance`);
  });

  it("known: the situation in words and the hours", async () => {
    settings({ workloadHours: 60, minimumAttendance: 0.75 });
    slot(1, "08:00", "12:00");
    ctx.db.update(lessons).set({ attendance: "absent" }).where(eq(lessons.date, "2026-09-07")).run();
    await show();
    expect(region("Presença").textContent).toContain("Dentro do limiteFaltou 4 h de 15 h permitidas.");
  });
});

describe("Próximas avaliações", () => {
  it("none ahead: past ones and the ones without a date do not count", async () => {
    assess("P1", "2026-09-13");
    assess("P2", null);
    await show();
    const card = region("Próximas avaliações");
    expect(card.textContent).toContain("Nenhuma avaliação com data pela frente.");
    expect(within(card).getByRole("link").getAttribute("href")).toBe(`${href}/grades`);
  });

  it("at most three, from today on, by date, with the course, the weekday and the weight", async () => {
    assess("P4", "2026-11-30");
    assess("P3", "2026-11-02", null);
    assess("P1", "2026-09-14");
    assess("P2", "2026-10-05", 0.4);
    await show();
    const items = within(region("Próximas avaliações")).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Prova P1, Cálculo"),
      expect.stringContaining("segunda, 05/10/2026 · peso 40%"),
      expect.stringContaining("segunda, 02/11/2026 · sem peso"),
    ]);
  });
});

it("keeps the notice of a confirmed reading on top, and the anchors of the sections", async () => {
  const { container } = await show({ confirmed: "syllabus", count: "2" });
  expect(container.firstElementChild!.firstElementChild!.textContent).toContain("2 avaliações adicionadas");
  expect(container.querySelector("#horario")).toBeTruthy();
  expect(container.querySelector("#materiais")).toBeTruthy();
});

describe("weights that do not reach 100% yet", () => {
  it.each([7, 5])("grade %d in the only exam: partial average, in progress, and what is missing", async (grade) => {
    assess("P1", null);
    assess("P2", null, null);
    ctx.db.update(assessments).set({ grade }).where(eq(assessments.name, "P1")).run();
    await show();
    const card = region("Média").textContent!;
    expect(card).toContain("Média parcial");
    expect(card).toContain("Em andamento");
    expect(card).toContain("Os pesos cadastrados somam 30%. Faltam 70% para fechar a média. P2 está sem peso.");
    expect(card).not.toMatch(/Aprovado|Reprovado|Média final|você precisa/);
  });
});

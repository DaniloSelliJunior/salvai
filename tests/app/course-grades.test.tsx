// @vitest-environment jsdom
import { eq } from "drizzle-orm";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CourseGradesPage from "@/app/terms/[termId]/courses/[courseId]/grades/page";
import type { Db } from "@/db/open";
import { assessments, courses, events } from "@/db/schema";
import { gradingRuleSchema } from "@/domain/grading/rule";
import { seed } from "../helpers/seed";
import { createTestDb } from "../helpers/test-db";

// The "Notas" tab with the real Server Functions and a test database: what is
// typed is saved, and the page rendered again (as revalidatePath() does in
// the app) shows the new average.
const shared = vi.hoisted(() => ({ db: undefined as Db | undefined, userId: "" }));
vi.mock("@/db", () => ({ getDb: async () => shared.db }));
vi.mock("@/db/users", async (original) => ({
  ...(await original<typeof import("@/db/users")>()),
  getCurrentUser: async () => ({ id: shared.userId }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

let ctx: ReturnType<typeof createTestDb>;
let params: Promise<{ termId: string; courseId: string }>;
let refresh: () => Promise<void>;
beforeEach(async () => {
  ctx = createTestDb();
  const s = seed(ctx.db);
  shared.db = ctx.db;
  shared.userId = s.userId;
  const term = s.term();
  params = Promise.resolve({ termId: term.id, courseId: s.course(term.id).id });
  const page = () => CourseGradesPage({ params, searchParams: Promise.resolve({}) });
  const { rerender } = render(await page());
  refresh = async () => rerender(await page());
});
afterEach(() => {
  cleanup();
  ctx.cleanup();
});

const click = (name: string, inside: HTMLElement = document.body) =>
  act(async () => void fireEvent.click(within(inside).getByRole("button", { name })));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
// The row header may also hold a note ("Fora da média: ...").
const row = (name: string) => screen.getByRole("rowheader", { name: (text) => text.startsWith(name) }).closest("tr")!;
const find = (name: string) => ctx.db.select().from(assessments).where(eq(assessments.name, name)).get();
const summary = () => screen.getByRole("region", { name: "Média" }).textContent + screen.getByRole("region", { name: "Situação" }).textContent!;

async function add(name: string, weight: string, date = "") {
  await click("Adicionar avaliação");
  type("Nome", name);
  type("Peso em % (opcional)", weight);
  if (date) type("Data (opcional)", date);
  await click("Salvar avaliação");
  await refresh();
}
async function grade(name: string, value: string) {
  const field = within(row(name)).getByRole("textbox");
  fireEvent.change(field, { target: { value } });
  await act(async () => void fireEvent.blur(field));
  await refresh();
}

describe("assessments in the Notas tab", () => {
  it("creates the first from the empty state and the next from the title", async () => {
    expect(screen.getByText("Nenhuma avaliação cadastrada")).toBeTruthy();
    await add("P1", "40", "02102026");
    expect(find("P1")).toMatchObject({ weight: 0.4 });
    expect(row("P1").textContent).toContain("02/10/2026");
    expect(screen.queryByText("Nenhuma avaliação cadastrada")).toBeNull();
    await add("P2", "30");
    expect(screen.getByText("A nota é salva ao sair do campo. Os pesos somam 70%.")).toBeTruthy();
  });

  it("a refused form keeps the dialog open with the message", async () => {
    await add("P1", "40");
    await click("Adicionar avaliação");
    type("Nome", "p1");
    await click("Salvar avaliação");
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toBeTruthy();
    expect(ctx.db.select().from(assessments).all()).toHaveLength(1);
  });

  it("editing weight and date changes the average and what is needed, and keeps the grades", async () => {
    await add("P1", "50");
    await add("P2", "25");
    await add("P3", "25");
    await grade("P1", "4");
    await grade("P2", "8");
    // (4 × 50 + 8 × 25) ÷ 75; needs (6 − 4) ÷ 0,25.
    expect(summary()).toContain("5,3");
    expect(summary()).toContain("você precisa de 8,0.");

    await click("Editar avaliação", row("P2"));
    expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("P2");
    type("Peso em % (opcional)", "50");
    type("Data (opcional)", "06112026");
    await click("Salvar alterações");
    await refresh();
    // (4 × 50 + 8 × 50) ÷ 100; needs (6 × 1,25 − 6) ÷ 0,25.
    expect(summary()).toMatch(/Média parcial \(só o que já tem nota\)6,0/);
    expect(summary()).toContain("você precisa de 6,0.");
    expect(row("P2").textContent).toContain("06/11/2026");
    expect(find("P2")).toMatchObject({ weight: 0.5, grade: 8 });
    expect((within(row("P2")).getByRole("textbox") as HTMLInputElement).value).toBe("8");
  });

  it("removing asks first, and takes the assessment and its event", async () => {
    await add("P1", "50", "02102026");
    await add("P2", "50");
    await grade("P2", "7");
    await click("Remover avaliação", row("P1"));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.textContent).toContain('"P1" sai da disciplina e do calendário.');
    expect(find("P1")).toBeTruthy();
    await click("Remover", dialog);
    await refresh();
    expect(find("P1")).toBeUndefined();
    expect(ctx.db.select().from(events).all()).toEqual([]);
    expect(find("P2")?.grade).toBe(7);
    expect(screen.queryByRole("rowheader", { name: "P1" })).toBeNull();
    // Without P1, half of the weights is gone: the average does not close.
    expect(summary()).toContain("Os pesos cadastrados somam 50%.");
  });

  describe("what the question before removing says", () => {
    async function ask(name: string) {
      await click("Remover avaliação", row(name));
      return screen.getByRole("alertdialog");
    }
    const GRADE = "também será apagada.";
    const RULE = "A regra ficará sem esta parte.";

    it("the grade that goes away too, in the destructive style", async () => {
      await add("P1", "50");
      await add("P2", "50");
      await grade("P1", "5");
      const dialog = await ask("P1");
      expect(dialog.textContent).toContain('"P1" sai da disciplina.');
      expect(dialog.textContent).toContain("A nota 5,0 também será apagada.");
      expect(dialog.textContent).not.toContain(RULE); // the default rule is not a saved one
      expect(within(dialog).getByRole("button", { name: "Remover" }).className).toContain("text-destructive");
      await click("Manter", dialog);
      expect((await ask("P2")).textContent).not.toContain(GRADE);
    });

    it("the grade kept behind an exam marked as missed counts", async () => {
      await add("P1", "50");
      await grade("P1", "7,5");
      await click("Marcar prova perdida: P1", row("P1"));
      await refresh();
      expect((await ask("P1")).textContent).toContain("A nota 7,5 também será apagada.");
    });

    it("the saved rule that loses a part, only for what is linked to it", async () => {
      for (const name of ["P1", "P2", "Sub", "Rec"]) await add(name, "50");
      const link = (name: string, values: object) => ctx.db.update(assessments).set(values).where(eq(assessments.name, name)).run();
      link("P1", { ruleKey: "a" });
      link("Sub", { role: "substitute" });
      link("Rec", { role: "complementary" }); // but the rule has no recovery
      const gradingRule = gradingRuleSchema.parse({
        version: 1, scale: 10, passingGrade: 6, components: [{ id: "a", name: "P1", weight: 1 }],
        substituteExam: { mode: "replaces_lowest", componentIds: ["a"], requiresDocument: false },
      });
      ctx.db.update(courses).set({ gradingRule }).run();
      await refresh();
      for (const [name, says] of [["P1", true], ["P2", false], ["Sub", true], ["Rec", false]] as const) {
        const dialog = await ask(name);
        expect([name, dialog.textContent!.includes(RULE)]).toEqual([name, says]);
        expect(dialog.textContent).not.toContain(GRADE);
        await click("Manter", dialog);
      }
    });
  });
});

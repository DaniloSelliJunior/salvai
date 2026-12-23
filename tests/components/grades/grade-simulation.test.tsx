// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CourseGrades } from "@/components/grades/course-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import type { ViewAssessment } from "@/domain/grading/grades-view";
import { type GradingRule, gradingRuleSchema } from "@/domain/grading/rule";

// Every Server Function the tab can reach.
const { actions } = vi.hoisted(() => ({ actions: vi.fn(async () => ({ errors: {}, done: true })) }));
vi.mock("@/actions/grades", () => ({ setGradeAction: actions, setMissedAction: actions }));
vi.mock("@/actions/calendar", () => ({
  createAssessmentAction: actions,
  updateAssessmentAction: actions,
  deleteAssessmentAction: actions,
}));
afterEach(() => {
  cleanup();
  actions.mockClear();
});

const assessment = (id: string, values: Partial<ViewAssessment> = {}): ViewAssessment => ({
  id,
  name: id,
  kind: "exam",
  role: "regular",
  ruleKey: id,
  weight: 0.5,
  grade: null,
  maxGrade: null,
  missed: false,
  date: null,
  ...values,
});
const rule = gradingRuleSchema.parse({
  version: 1,
  passingGrade: 6,
  components: [
    { id: "P1", name: "P1", weight: 0.5 },
    { id: "P2", name: "P2", weight: 0.5 },
  ],
  substituteExam: { mode: "replaces_missed", componentIds: ["P1", "P2"] },
  complementary: { ifAverageBetween: [3, 5.99], onPass: { setAverageTo: 6 }, onFail: "keep" },
});

const show = (assessments: ViewAssessment[], saved: GradingRule | null = null) =>
  render(
    <CourseGrades
      courseId="c"
      gradesHref="/grades"
      term={{ startDate: "2026-08-05", endDate: "2026-12-11" }}
      assessments={assessments}
      rule={saved ?? defaultGradingRule(assessments)}
      isDefaultRule={saved === null}
      savedRuleInvalid={false}
      planRule={null}
      attendance={{ attended: null, minimum: null }}
    />,
  );

const openButton = () => screen.queryByRole("button", { name: "Simular nota" });
const enter = () => act(async () => void fireEvent.click(openButton()!));
const leave = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Sair da simulação" })));
const field = (name: string) => screen.getByRole("textbox", { name: `Nota simulada de ${name}` }) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const result = () => screen.getByRole("region", { name: "Resultado da simulação" });
const labels = () => screen.getAllByRole("textbox").map((input) => input.getAttribute("aria-label"));
const row = (name: string) => screen.getByRole("rowheader", { name: new RegExp(`^${name}`) }).closest("tr")!;

it("the button is there only when there is a grade to try", () => {
  show([assessment("P1", { grade: 5 }), assessment("P2")]);
  expect(openButton()).toBeTruthy();
  cleanup();
  show([assessment("P1", { grade: 5 }), assessment("P2", { grade: 5 })]);
  expect(openButton()).toBeNull();
  cleanup();
  show([assessment("P1", { weight: null })]); // no rule
  expect(openButton()).toBeNull();
  cleanup();
  // The recovery of the rule can still be tried.
  show([assessment("P1", { grade: 5 }), assessment("P2", { grade: 5 })], rule);
  expect(openButton()).toBeTruthy();
});

it("only what has no grade gets a field; the rest is locked", async () => {
  show([assessment("P1", { grade: 7.5 }), assessment("P2"), assessment("Extra", { ruleKey: null })], rule);
  await enter();
  expect(labels()).toEqual(["Nota simulada de P2", "Nota simulada de Substitutiva", "Nota simulada de Recuperação"]);
  expect(row("P1").textContent).toContain("7,5");
  expect(within(row("P1")).queryByText("simulada")).toBeNull();
  expect(within(row("P2")).getByText("simulada")).toBeTruthy();
  expect(within(row("P2")).queryByText("não cadastrada")).toBeNull();
  expect(within(row("Substitutiva")).getByText("não cadastrada")).toBeTruthy();
  expect(row("Extra").textContent).toContain("sem nota");
  // Nothing that changes real data can be reached.
  expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Sair da simulação"]);
  expect(screen.queryByRole("link", { name: "Editar regra" })).toBeNull();
});

it("a missed exam stays missed, and the substitute is what closes the average", async () => {
  show([assessment("P1", { missed: true }), assessment("P2", { grade: 6 })], rule);
  await enter();
  expect(within(row("P1")).getByText("Prova perdida")).toBeTruthy();
  expect(within(row("P1")).queryByRole("textbox")).toBeNull();
  expect(result().textContent).toContain("Média parcial nesta simulação");
  type("Substitutiva", "8");
  expect(result().textContent).toContain("Média final nesta simulação7,0");
  expect(result().textContent).toContain("Você passaria");
});

it("the result follows what is typed, politely, and only says it passes with everything filled", async () => {
  show([assessment("P1", { grade: 5 }), assessment("P2")]);
  await enter();
  expect(screen.getByText("Simulação: nada é salvo")).toBeTruthy();
  expect(result().textContent).toContain("Média parcial nesta simulação5,0");
  expect(result().textContent).toContain("você precisa de 7,0.");
  expect(result().textContent).not.toMatch(/Você (não )?passaria/);
  type("P2", "8");
  const live = screen.getByText("Média final nesta simulação").closest("[aria-live]")!;
  expect(live.getAttribute("aria-live")).toBe("polite");
  expect(live.textContent).toContain("6,5");
  expect(live.textContent).toContain("Você passaria");
  expect(result().textContent).toContain("Média: 5,0 × 50% + 8,0 × 50% = 6,5");
  // Green is only for a real result.
  expect(result().innerHTML).not.toMatch(/\b(bg|text|border)-ok/);
  type("P2", "2,5");
  expect(result().textContent).toContain("Você não passaria");
  expect(result().textContent).toContain("Média final 3,75, abaixo de 6,0.");
});

it("a value out of range is refused next to the field and does not count", async () => {
  show([assessment("P1", { grade: 5 }), assessment("P2", { maxGrade: 20 })]);
  await enter();
  type("P2", "21");
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toBe("Use um número de 0 a 20.");
  expect(field("P2").getAttribute("aria-describedby")).toBe(alert.id);
  expect(result().textContent).toContain("Média parcial nesta simulação5,0");
  type("P2", "16");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(result().textContent).toContain("6,5");
});

it("leaving restores the page, forgets what was typed, and the focus goes and comes back", async () => {
  show([assessment("P1", { grade: 5 }), assessment("P2")]);
  const before = labels();
  await enter();
  expect(document.activeElement).toBe(field("P2"));
  type("P2", "10");
  await leave();
  expect(document.activeElement).toBe(openButton());
  expect(labels()).toEqual(before);
  expect((screen.getByRole("textbox", { name: /^Nota de P2/ }) as HTMLInputElement).value).toBe("");
  expect(screen.getByRole("region", { name: "Média" }).textContent).toContain("5,0");
  expect(screen.getByRole("button", { name: "Adicionar avaliação" })).toBeTruthy();
  await enter();
  expect(field("P2").value).toBe("");
});

it("calls no Server Function and keeps nothing in the browser", async () => {
  const store = vi.spyOn(Storage.prototype, "setItem");
  show([assessment("P1", { grade: 5 }), assessment("P2")], rule);
  await enter();
  for (const name of ["P2", "Substitutiva", "Recuperação"]) {
    type(name, "8");
    fireEvent.keyDown(field(name), { key: "Enter" });
    await act(async () => void fireEvent.blur(field(name)));
  }
  await leave();
  expect(actions).not.toHaveBeenCalled();
  expect(store).not.toHaveBeenCalled();
  store.mockRestore();
});

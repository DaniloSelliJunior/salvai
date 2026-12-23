// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/form-state";
import { CourseGrades } from "@/components/grades/course-grades";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import type { ViewAssessment } from "@/domain/grading/grades-view";
import { type GradingRule, gradingRuleSchema } from "@/domain/grading/rule";

const setGrade = vi.fn<(id: string, text: string) => Promise<FormState>>();
const setMissed = vi.fn<(id: string, missed: boolean) => Promise<FormState>>();
vi.mock("@/actions/grades", () => ({
  setGradeAction: (id: string, text: string) => setGrade(id, text),
  setMissedAction: (id: string, missed: boolean) => setMissed(id, missed),
}));

vi.mock("@/actions/calendar", () => ({
  createAssessmentAction: vi.fn(),
  updateAssessmentAction: vi.fn(),
  deleteAssessmentAction: vi.fn(),
}));

beforeEach(() => {
  setGrade.mockReset().mockResolvedValue({ errors: {}, done: true });
  setMissed.mockReset().mockResolvedValue({ errors: {}, done: true });
});
afterEach(cleanup);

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

type Props = Partial<React.ComponentProps<typeof CourseGrades>>;
const page = (assessments: ViewAssessment[], rule: GradingRule | null, props: Props = {}) => (
  <CourseGrades
    courseId="c"
    gradesHref="/grades"
    term={{ startDate: "2026-08-05", endDate: "2026-12-11" }}
    assessments={assessments}
    rule={rule ?? defaultGradingRule(assessments)}
    isDefaultRule={rule === null}
    savedRuleInvalid={false}
    planRule={null}
    attendance={{ attended: null, minimum: null }}
    {...props}
  />
);
const show = (assessments: ViewAssessment[], rule: GradingRule | null = null, props: Props = {}) =>
  render(page(assessments, rule, props));

const field = (name: string) => screen.getByRole("textbox", { name: new RegExp(`^Nota de ${name},`) }) as HTMLInputElement;
const change = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const leave = (name: string) => act(async () => void fireEvent.blur(field(name)));
const DEFAULT_NOTICE = /Regra padrão: média ponderada das avaliações, aprovação com 6,0/;

describe("summary", () => {
  it("never closes the average while the weights do not reach 100%", () => {
    show([assessment("P1", { weight: 0.3, grade: 7 }), assessment("P2", { weight: null })]);
    expect(screen.getByRole("region", { name: "Média" }).textContent).toContain("Média parcial");
    const situation = screen.getByRole("region", { name: "Situação" });
    expect(within(situation).getByText("Em andamento")).toBeTruthy();
    expect(situation.textContent).toContain("Os pesos cadastrados somam 30%. Faltam 70% para fechar a média. P2 está sem peso.");
    expect(document.body.textContent).not.toMatch(/Aprovado|Reprovado|você precisa/);
  });

  it("shows the partial average, the points and the situation in words", () => {
    show([assessment("P1", { grade: 6.5 }), assessment("P2")]);
    const card = screen.getByRole("region", { name: "Média" });
    expect(card.textContent).toContain("Média parcial (só o que já tem nota)");
    expect(within(card).getByText("6,5")).toBeTruthy();
    expect(card.textContent).toContain("Já vale 3,25 pontos de 10 · falta P2");
    const situation = screen.getByRole("region", { name: "Situação" });
    expect(within(situation).getByText("Em andamento")).toBeTruthy();
    expect(situation.textContent).toContain("você precisa de 5,5.");
    expect(within(situation).getByText("Ver conta")).toBeTruthy();
    expect(situation.textContent).toContain("Média: (6,5 × 50%) ÷ 50% = 6,5");
  });

  it("without grades says so, with no calculation", () => {
    show([assessment("P1")]);
    expect(screen.getByText("Ainda sem notas")).toBeTruthy();
    expect(screen.queryByText("Ver conta")).toBeNull();
  });

  it.each([
    [8, "Aprovado"],
    [3, "Reprovado por nota"],
  ])("grade %d in everything: %s", (grade, label) => {
    show([assessment("P1", { grade, weight: 1 })]);
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("Média final")).toBeTruthy();
  });

  it("without any weight there is no average, but the grades can be typed", () => {
    show([assessment("P1", { weight: null })]);
    expect(screen.getByText("Ainda sem média")).toBeTruthy();
    expect(field("P1")).toBeTruthy();
  });
});

describe("grade field", () => {
  it("saves on leaving the field, with the comma, and only when it changed", async () => {
    show([assessment("P1", { grade: 6 })]);
    expect(field("P1").value).toBe("6");
    await leave("P1");
    expect(setGrade).not.toHaveBeenCalled();
    change("P1", "7,5");
    await leave("P1");
    expect(setGrade.mock.calls).toEqual([["P1", "7,5"]]);
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain("Nota salva.");
  });

  it("Enter saves, and leaving afterwards does not save again", async () => {
    show([assessment("P1")]);
    change("P1", "8");
    await act(async () => void fireEvent.keyDown(field("P1"), { key: "Enter" }));
    await leave("P1");
    expect(setGrade).toHaveBeenCalledTimes(1);
  });

  it("clearing the field clears the grade", async () => {
    show([assessment("P1", { grade: 6 })]);
    change("P1", "");
    await leave("P1");
    expect(setGrade.mock.calls).toEqual([["P1", ""]]);
    expect(field("P1").placeholder).toBe("sem nota");
  });

  it.each(["11", "-1", "dez"])("refuses %j next to the field, without calling the server", async (value) => {
    show([assessment("P1"), assessment("P2")]);
    change("P1", value);
    await leave("P1");
    expect(setGrade).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Use um número de 0 a 10.");
    expect(field("P1").getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(field("P1").getAttribute("aria-describedby")!)).toBe(screen.getByRole("alert"));
    expect(field("P2").getAttribute("aria-invalid")).toBeNull();
    change("P1", "9");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a refusal of the server or a lost connection shows on the field and can be tried again", async () => {
    show([assessment("P1")]);
    setGrade.mockResolvedValueOnce({ errors: { form: "Não encontrado. Recarregue a página." } });
    change("P1", "9");
    await leave("P1");
    expect(screen.getByRole("alert").textContent).toContain("Não encontrado");
    setGrade.mockRejectedValueOnce(new Error("offline"));
    await leave("P1");
    expect(screen.getByRole("alert").textContent).toContain("Tente de novo");
    await leave("P1");
    expect(setGrade).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(field("P1").value).toBe("9");
  });

  it("follows the value the server saved", async () => {
    const { rerender } = show([assessment("P1")]);
    change("P1", "7.50");
    await leave("P1");
    rerender(page([assessment("P1", { grade: 7.5 })], null));
    expect(field("P1").value).toBe("7,5");
  });

  it("uses the maximum of the assessment", async () => {
    show([assessment("P1", { maxGrade: 100 })]);
    change("P1", "85");
    await leave("P1");
    expect(setGrade).toHaveBeenCalledTimes(1);
  });
});

describe("missed exam", () => {
  it("only an exam can be marked, and marking takes the field away", async () => {
    show([assessment("P1"), assessment("T1", { kind: "assignment" })]);
    expect(screen.queryByRole("button", { name: "Marcar prova perdida: T1" })).toBeNull();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Marcar prova perdida: P1" })));
    expect(setMissed.mock.calls).toEqual([["P1", true]]);
  });

  it("a missed exam says so and can be undone", async () => {
    show([assessment("P1", { missed: true }), assessment("P2")]);
    expect(screen.getByText("Prova perdida")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /^Nota de P1/ })).toBeNull();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Desfazer: prova perdida em P1" })));
    expect(setMissed.mock.calls).toEqual([["P1", false]]);
  });
});

describe("rule", () => {
  const rule = gradingRuleSchema.parse({
    version: 1,
    passingGrade: 6,
    components: [
      { id: "P1", name: "P1", weight: 0.6, minimumGrade: 4 },
      { id: "proj", name: "Projeto", weight: 0.4, aggregation: "weighted", items: [{ id: "S1", weight: 0.4 }, { id: "S2", weight: 0.6 }] },
    ],
  });
  const list = [assessment("P1"), assessment("S1", { grade: 8, kind: "assignment" }), assessment("S2", { kind: "assignment" })];

  it("the default rule is announced; a saved one is not; both can be edited", () => {
    const edit = () => screen.getByRole("link", { name: "Editar regra" }).getAttribute("href");
    show([assessment("P1")]);
    expect(screen.getByText(DEFAULT_NOTICE)).toBeTruthy();
    expect(screen.queryByText("Regra salva")).toBeNull();
    expect(edit()).toBe("/grades/rule");
    cleanup();
    show(list, rule);
    expect(screen.queryByText(DEFAULT_NOTICE)).toBeNull();
    expect(screen.getByText("Regra salva")).toBeTruthy();
    expect(edit()).toBe("/grades/rule");
  });

  it("the sum of the weights is the one of the rule in use", () => {
    const own = [assessment("P1", { weight: 0.2 }), assessment("S1", { weight: 0.1 })];
    show(own);
    expect(document.body.textContent).toContain("Os pesos somam 30%.");
    cleanup();
    show(own, rule);
    expect(document.body.textContent).toContain("Os pesos somam 100%.");
  });

  it("an exam marked as missed that became the substitute has its grade field", () => {
    show([...list, assessment("Sub", { role: "substitute", ruleKey: null, missed: true })], rule);
    expect(field("Sub")).toBeTruthy();
  });

  it("shows the group with its partial grade, its items and the minimum of a component", () => {
    show(list, rule);
    const row = (name: string) => screen.getByRole("rowheader", { name: new RegExp(`^${name}`) }).closest("tr")!;
    expect(row("Projeto").textContent).toContain("8,0 até agora");
    expect(within(row("Projeto")).queryByRole("textbox")).toBeNull();
    expect(row("S1").textContent).toContain("40% do grupo");
    expect(row("S1").closest("tbody")).toBe(row("Projeto").closest("tbody"));
    expect(field("S1").value).toBe("8");
    expect(row("P1").textContent).toContain("mín. 4,0");
  });

  it("shows the text copied from the plan as text, linked to its page", () => {
    show(list, rule, { planRule: { text: "MF = <b>P1</b>", page: 3, materialId: "m1" } });
    expect(screen.getByText("MF = <b>P1</b>")).toBeTruthy();
    expect(screen.getByRole("link", { name: "p. 3" }).getAttribute("href")).toBe("/api/materials/m1/file#page=3");
  });

  it("a saved rule that cannot be read is said, not hidden", () => {
    show([assessment("P1")], null, { savedRuleInvalid: true });
    expect(screen.getByText(/A regra salva desta disciplina não pôde ser lida/)).toBeTruthy();
  });
});

it("without assessments offers adding one right there, and shows no cards", async () => {
  show([]);
  expect(screen.getByText("Nenhuma avaliação cadastrada")).toBeTruthy();
  await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Adicionar avaliação" })));
  expect(screen.getByRole("dialog", { name: "Adicionar avaliação" })).toBeTruthy();
  expect(screen.queryByRole("region", { name: "Situação" })).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
});

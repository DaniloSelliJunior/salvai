// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/form-state";
import { RuleEditor } from "@/components/grades/rule-editor/rule-editor";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import { type GradingRule, gradingRuleSchema } from "@/domain/grading/rule";
import type { EditorAssessment, RuleLinks } from "@/domain/grading/rule-editor";
import { browserWarns, clickLink } from "../../helpers/leaving";

type Payload = { rule: GradingRule; links: RuleLinks };
const save = vi.fn<(courseId: string, payload: Payload) => Promise<FormState>>();
vi.mock("@/actions/grades", () => ({
  saveGradingRuleWithLinksAction: (courseId: string, payload: Payload) => save(courseId, payload),
}));
const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  save.mockReset().mockResolvedValue({ errors: {}, done: true });
  push.mockReset();
});
afterEach(cleanup);

const assessment = (id: string, values: Partial<EditorAssessment> = {}): EditorAssessment => ({
  id, name: id, kind: "exam", role: "regular", ruleKey: null, date: null, weight: null, ...values,
});
const LIST = [
  assessment("P1", { date: "2026-10-02" }),
  assessment("P2"),
  assessment("L1", { kind: "assignment" }),
  assessment("L2", { kind: "assignment" }),
  assessment("Sub"),
];
const DEFAULT = defaultGradingRule([{ id: "P1", name: "P1", weight: 0.5 }, { id: "P2", name: "P2", weight: 0.3 }]);

type Props = Partial<React.ComponentProps<typeof RuleEditor>>;
const show = (props: Props = {}) =>
  render(
    <RuleEditor
      courseId="c"
      gradesHref="/notas"
      rule={DEFAULT}
      isDefaultRule
      savedRuleInvalid={false}
      assessments={LIST}
      minimumAttendance={0.75}
      planRule={null}
      {...props}
    />,
  );
const SAVED = gradingRuleSchema.parse({
  version: 1,
  scale: 20,
  passingGrade: 12,
  components: [
    { id: "a", name: "Provas", weight: 0.6, minimumGrade: 8 },
    { id: "b", name: "Listas", weight: 0.4, dropLowest: 1, items: [{ id: "b1", name: "L1" }, { id: "b2", name: "L2" }] },
  ],
  substituteExam: { mode: "replaces_missed", componentIds: ["a"], requiresDocument: true },
  complementary: { ifAverageBetween: [10, 11.9], minimumAttendance: 0.75, onPass: { setAverageTo: 12 }, onFail: "keep" },
});
const LINKED = [
  { ...LIST[0], ruleKey: "a" }, LIST[1], { ...LIST[2], ruleKey: "b1" }, { ...LIST[3], ruleKey: "b2" }, { ...LIST[4], role: "substitute" as const },
];
const showSaved = (props: Props = {}) => show({ rule: SAVED, isDefaultRule: false, assessments: LINKED, ...props });

const button = (name: string | RegExp, inside: HTMLElement = document.body) => within(inside).getByRole("button", { name });
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const component = (name: string) => screen.getByRole("listitem", { name: `Componente ${name}` });
const field = (label: string, inside: HTMLElement = document.body) => within(inside).getByLabelText(label) as HTMLInputElement;
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const toggle = (name: string) => screen.getByRole("switch", { name });
const submit = () => click(button("Salvar regra"));
const alerts = () => screen.queryAllByRole("alert").map((alert) => alert.textContent);
async function link(name: string, item: string) {
  await click(button("Ligar avaliação", component(name)));
  await click(await screen.findByRole("menuitem", { name: item }));
}
const SUBSTITUTE = "A disciplina tem prova substitutiva";
const RECOVERY = "A disciplina tem recuperação";
const ATTENDANCE = "Exige a presença mínima da disciplina";

describe("initial state", () => {
  it("without a saved rule: the default one, each component with its assessment", () => {
    show();
    expect(field("Notas de 0 a").value).toBe("10");
    expect(field("Média para aprovar").value).toBe("6,0");
    expect(field("Peso (%)", component("P1")).value).toBe("50");
    expect(component("P1").textContent).toContain("P1 · 02/10");
    expect(button(/sem mínimo/, component("P1"))).toBeTruthy();
    expect(toggle(SUBSTITUTE).getAttribute("aria-checked")).toBe("false");
    expect(toggle(RECOVERY).getAttribute("aria-checked")).toBe("false");
    expect(document.body.textContent).toContain("Avaliações fora da regra: L1, L2, Sub");
    expect(document.body.textContent).toContain("A presença mínima fica na aba Presença (75%).");
    expect(screen.queryByRole("region", { name: "O que o plano diz" })).toBeNull();
  });

  it("with a saved rule: everything filled in", () => {
    showSaved();
    expect(field("Notas de 0 a").value).toBe("20");
    expect(field("Nota mínima", component("Provas")).value).toBe("8,0");
    expect(button("Média simples").getAttribute("aria-pressed")).toBe("true");
    expect(field("Quantas").value).toBe("1");
    expect(button("Prova que faltei").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("Qual avaliação cadastrada é a substitutiva?").textContent).toContain("Sub");
    expect(screen.getByLabelText("Qual avaliação cadastrada é a recuperação?").textContent).toContain("Ainda não cadastrada");
    expect(field("Até").value).toBe("11,9");
    expect(document.body.textContent).toContain("Avaliações fora da regra: P2");
  });

  it("says when the saved rule could not be read", () => {
    show({ savedRuleInvalid: true });
    expect(document.body.textContent).toContain("A regra salva não pôde ser lida por esta versão. Montar de novo vai substituí-la.");
  });

  it("shows the text of the plan as text, with the page", () => {
    show({ planRule: { text: "MF = <b>P1</b>", page: 3, materialId: "m" }, minimumAttendance: null });
    const card = screen.getByRole("region", { name: "O que o plano diz" });
    expect(card.textContent).toContain("MF = <b>P1</b>");
    expect(within(card).getByRole("link", { name: "p. 3" }).getAttribute("href")).toBe("/api/materials/m/file#page=3");
    expect(document.body.textContent).toContain("(ainda não definida)");
  });
});

describe("components", () => {
  it("links a second assessment, opens how they enter and the drop, and saves the links", async () => {
    show();
    expect(screen.queryByText("Várias avaliações neste componente: como entram?")).toBeNull();
    await link("P2", "L1");
    await link("P2", "L2");
    expect(document.body.textContent).toContain("Avaliações fora da regra: Sub");
    await click(button("Média ponderada"));
    for (const [name, weight] of [["P2", "50"], ["L1", "25"], ["L2", "25"]]) type(field(`Peso de ${name} (%)`), weight);
    await click(toggle("Descartar a menor nota"));
    type(field("Quantas"), "2");
    await submit();
    const { rule, links } = save.mock.calls[0][1];
    const items = rule.components[1].items!;
    expect(rule.components[1]).toMatchObject({ id: "P2", aggregation: "weighted", dropLowest: 2 });
    expect(items.map((item) => [item.name, item.weight, links.leafLinks[item.id]])).toEqual([["P2", 0.5, "P2"], ["L1", 0.25, "L1"], ["L2", 0.25, "L2"]]);
    expect(links.leafLinks.P1).toBe("P1");
    expect(push).toHaveBeenCalledWith("/notas");
  });

  it("unlinks with the x, back to a single component", async () => {
    showSaved();
    await click(button("Desligar L1"));
    expect(screen.queryByText("Várias avaliações neste componente: como entram?")).toBeNull();
    expect(document.body.textContent).toContain("Avaliações fora da regra: P2, L1");
    await submit();
    expect(save.mock.calls[0][1].links.leafLinks).toEqual({ a: "P1", b: "L2" });
  });

  it("the menu does not offer what is already linked", async () => {
    show();
    await click(button("Ligar avaliação", component("P1")));
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual(["L1", "L2", "Sub"]);
  });

  it("adds a component, and removes one only after the confirmation", async () => {
    show();
    await click(button("Adicionar componente"));
    type(field("Nome", component("sem nome")), "Projeto");
    expect(component("Projeto")).toBeTruthy();
    await click(button('Remover componente "P1"'));
    expect(screen.getByRole("alertdialog").textContent).toContain("As avaliações e as notas continuam cadastradas.");
    expect(screen.getByText("Pesos somam 80%")).toBeTruthy();
    await click(button("Remover", screen.getByRole("alertdialog")));
    expect(screen.getByText("Pesos somam 30%")).toBeTruthy();
    expect(document.body.textContent).toContain("Avaliações fora da regra: P1, L1");
  });

  it("the minimum opens on tap and is saved", async () => {
    show();
    await click(button(/sem mínimo/, component("P1")));
    type(field("Nota mínima", component("P1")), "4,5");
    await submit();
    expect(save.mock.calls[0][1].rule.components[0].minimumGrade).toBe(4.5);
  });

  it("weights that do not add up to 100% do not block; an invalid field does", async () => {
    show();
    expect(screen.getByText("Pesos somam 80%")).toBeTruthy();
    await submit();
    expect(save).toHaveBeenCalledTimes(1);
    type(field("Peso (%)", component("P1")), "abc");
    await submit();
    expect(save).toHaveBeenCalledTimes(1);
    expect(alerts()).toEqual(["Informe o peso em %, maior que 0 e até 100 (ex.: 30)."]);
    expect(document.activeElement).toBe(field("Peso (%)", component("P1")));
    type(field("Peso (%)", component("P1")), "70");
    expect(alerts()).toEqual([]);
    expect(screen.getByText("Pesos somam 100%")).toBeTruthy();
  });
});

describe("substitute exam", () => {
  it.each([
    ["Prova que faltei", "replaces_missed"],
    ["Menor nota", "replaces_lowest"],
    ["As duas: a que faltei, senão a menor", "replaces_missed_or_lowest"],
  ])("%s saves %s", async (text, mode) => {
    show();
    expect(screen.queryByText("Ela vale no lugar de:")).toBeNull();
    await click(toggle(SUBSTITUTE));
    await submit();
    expect(alerts()).toEqual(["Escolha no lugar de que nota ela vale.", "Escolha pelo menos um componente."]);
    await click(button(text));
    await click(button("P2", screen.getByRole("group", { name: "Vale para os componentes:" })));
    await click(toggle("Exige documento (atestado)"));
    await submit();
    expect(save.mock.calls[0][1].rule.substituteExam).toEqual({ mode, componentIds: ["P2"], requiresDocument: true, onlyIfHigher: true });
  });

  it("warns when the saved rule also replaced a higher grade, and saving changes it", async () => {
    const text = /^Esta regra troca a nota mesmo quando a da substitutiva é menor\. Salvar pelo editor passa a trocar só quando for maior\.$/;
    showSaved();
    expect(screen.queryByText(text)).toBeNull();
    cleanup();
    showSaved({ rule: { ...SAVED, substituteExam: { ...SAVED.substituteExam!, onlyIfHigher: false } } });
    expect(within(screen.getByRole("region", { name: "Prova substitutiva" })).getByText(text)).toBeTruthy();
    await submit();
    expect(save.mock.calls[0][1].rule.substituteExam?.onlyIfHigher).toBe(true);
  });

  it("chooses among the exams that are not linked", async () => {
    show();
    await click(toggle(SUBSTITUTE));
    await click(button("Menor nota"));
    await click(button("P1", screen.getByRole("group", { name: "Vale para os componentes:" })));
    const select = screen.getByLabelText("Qual avaliação cadastrada é a substitutiva?");
    await click(select);
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Ainda não cadastrada", "Sub"]);
    fireEvent.pointerDown(options[1]);
    await click(options[1]);
    expect(document.body.textContent).toContain("Avaliações fora da regra: L1, L2");
    expect(document.body.textContent).not.toContain("L2, Sub");
    await submit();
    expect(save.mock.calls[0][1].links.substituteAssessmentId).toBe("Sub");
  });
});

describe("recovery", () => {
  it("opens with the suggestion and saves the attendance of the course only when required", async () => {
    show({ minimumAttendance: 0.7 });
    expect(screen.queryByLabelText("De")).toBeNull();
    await click(toggle(RECOVERY));
    expect([field("De").value, field("Até").value, field("Se passar na recuperação, a média vira").value]).toEqual(["3,0", "5,99", "6,0"]);
    expect(document.body.textContent).toContain("Hoje: 70%");
    await click(toggle(ATTENDANCE));
    await submit();
    expect(save.mock.calls[0][1].rule.complementary).toEqual({
      ifAverageBetween: [3, 5.99], minimumAttendance: 0.7, onPass: { setAverageTo: 6 }, onFail: "keep",
    });
  });

  it("without a minimum attendance in the course, the switch is off and says why", async () => {
    show({ minimumAttendance: null });
    await click(toggle(RECOVERY));
    expect((toggle(ATTENDANCE) as HTMLButtonElement).disabled).toBe(true);
    expect(document.body.textContent).toContain("Defina a presença mínima na aba Presença para usar isto.");
  });

  it("warns when the attendance of the course changed after the rule was saved", async () => {
    showSaved({ minimumAttendance: 0.7 });
    expect(document.body.textContent).toContain(
      "A presença da regra (75%) não é mais a da disciplina (70%). Salve a regra de novo para atualizar.",
    );
    await submit();
    expect(save.mock.calls[0][1].rule.complementary?.minimumAttendance).toBe(0.7);
  });
});

describe("saving", () => {
  it("shows what the server refused and keeps what was typed", async () => {
    save.mockResolvedValue({ errors: { form: "Recarregue a página.", "component:P1:links": "Não é desta disciplina." } });
    show();
    type(field("Média para aprovar"), "7");
    await submit();
    expect(alerts()).toEqual(["Recarregue a página.", "Não é desta disciplina."]);
    expect(field("Média para aprovar").value).toBe("7");
    expect(push).not.toHaveBeenCalled();
  });

  it("a failure of the connection keeps the form too", async () => {
    save.mockRejectedValue(new Error("offline"));
    show();
    await submit();
    expect(alerts()[0]).toContain("Nada foi alterado");
  });

  it("Cancelar and Voltar para Notas are links that save nothing", async () => {
    show();
    for (const name of ["Cancelar", "Voltar para Notas"])
      expect(screen.getByRole("link", { name }).getAttribute("href")).toBe("/notas");
    expect(save).not.toHaveBeenCalled();
  });
});

describe("leaving without saving", () => {
  const question = () => screen.queryByRole("alertdialog", { name: "Sair sem salvar?" });

  it("asks on 'Cancelar' and 'Voltar para Notas' only while something is different", async () => {
    show();
    expect(await clickLink(screen.getByRole("link", { name: "Cancelar" }))).toBe(false);
    type(field("Notas de 0 a"), "100");
    expect(await clickLink(screen.getByRole("link", { name: "Voltar para Notas" }))).toBe(true);
    expect(question()).toBeTruthy();
    await click(button("Continuar aqui"));
    type(field("Notas de 0 a"), "10");
    expect(await clickLink(screen.getByRole("link", { name: "Cancelar" }))).toBe(false);
    expect(browserWarns()).toBe(false);
  });

  it("does not ask after saving, and still does when the server refuses", async () => {
    save.mockResolvedValueOnce({ errors: { form: "Não deu." } });
    show();
    type(field("Média para aprovar"), "7,0");
    await submit();
    expect(browserWarns()).toBe(true);
    await submit();
    expect(push).toHaveBeenCalledWith("/notas");
    expect(browserWarns()).toBe(false);
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RuleProposalAnswer } from "@/actions/rule-proposal";
import { gradingRuleReplies } from "@/ai/fake-replies";
import { type GradingRuleResponse, gradingRuleResponseSchema } from "@/ai/grading-rule";
import { RuleEditor } from "@/components/grades/rule-editor/rule-editor";
import { defaultGradingRule } from "@/domain/grading/default-rule";
import type { EditorAssessment } from "@/domain/grading/rule-editor";

const propose = vi.fn<(courseId: string) => Promise<RuleProposalAnswer>>();
const accept = vi.fn(async () => {});
vi.mock("@/actions/rule-proposal", () => ({
  proposeGradingRuleAction: (courseId: string) => propose(courseId),
  acceptAiPrivacyAction: () => accept(),
}));
const save = vi.fn(async (...args: unknown[]) => (void args, { errors: {}, done: true }));
vi.mock("@/actions/grades", () => ({ saveGradingRuleWithLinksAction: (...args: unknown[]) => save(...args) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const response = (value: object) => gradingRuleResponseSchema.parse({ components: [], ...value });
const proposed = (value: GradingRuleResponse): RuleProposalAnswer => ({ status: "proposed", response: value });
// P1 is certain; the lists only look like the assessments of the course.
const PROPOSAL = response({
  scaleText: "0 a 10",
  passingText: "5,0",
  components: [{ name: "P1", weightText: "60%" }, { name: "Listas", weightText: "peso 4" }],
  substitute: { requiresDocument: true, componentNames: ["P1"] },
  notes: "Não fica claro o peso das <b>listas</b>.",
});

beforeEach(() => {
  propose.mockReset().mockResolvedValue(proposed(PROPOSAL));
  accept.mockClear();
  save.mockClear();
});
afterEach(cleanup);

const assessment = (name: string): EditorAssessment => ({ id: name, name, kind: "exam", role: "regular", ruleKey: null, date: null });
const DEFAULT = defaultGradingRule([{ id: "P1", name: "P1", weight: 1 }]);
const PLAN = { text: "Média = 0,6·P1 + 0,4·Listas", page: 2, materialId: "m" };
const show = (props: Partial<React.ComponentProps<typeof RuleEditor>> = {}) =>
  render(
    <RuleEditor
      courseId="c"
      gradesHref="/notas"
      rule={DEFAULT}
      isDefaultRule
      savedRuleInvalid={false}
      assessments={["P1", "Lista 1", "Lista 2"].map(assessment)}
      minimumAttendance={null}
      planRule={PLAN}
      {...props}
    />,
  );

const PROPOSE = "Propor regra com IA";
const button = (name: string, inside: HTMLElement = document.body) => within(inside).getByRole("button", { name });
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const field = (label: string, inside: HTMLElement = document.body) => within(inside).getByLabelText(label) as HTMLInputElement;
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const component = (name: string) => screen.getByRole("listitem", { name: `Componente ${name}` });
const notice = () => screen.queryByRole("status");
const dialog = () => screen.queryByRole("alertdialog");
const flags = (inside: HTMLElement = document.body) => within(inside).queryAllByText("Confira").length;

describe("the button", () => {
  it("shows up only with the text of the plan", () => {
    show({ planRule: null });
    expect(screen.queryByRole("button", { name: PROPOSE })).toBeNull();
    cleanup();
    show();
    expect(button(PROPOSE)).toBeTruthy();
    expect(screen.getByText(/Envia só este texto ao Google \(não o arquivo\)/)).toBeTruthy();
  });

  it("is busy during the call, and only once", async () => {
    let answer: (value: RuleProposalAnswer) => void = () => undefined;
    propose.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    show();
    await click(button(PROPOSE));
    const busy = button("Propondo…");
    expect([busy.getAttribute("aria-busy"), busy.getAttribute("aria-disabled")]).toEqual(["true", "true"]);
    await click(busy);
    expect(propose).toHaveBeenCalledTimes(1);
    await act(async () => answer(proposed(PROPOSAL)));
    expect(button(PROPOSE).getAttribute("aria-disabled")).not.toBe("true");
  });

  it("shows the sentence of the error and still works", async () => {
    propose.mockResolvedValueOnce({ status: "failed", message: "O limite diário da IA acabou." });
    show();
    await click(button(PROPOSE));
    expect(screen.getByRole("alert").textContent).toBe("O limite diário da IA acabou.");
    expect(notice()).toBeNull();
    await click(button(PROPOSE));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(notice()).toBeTruthy();
  });

  it("explains a server that does not answer", async () => {
    propose.mockRejectedValue(new Error("fetch"));
    show();
    await click(button(PROPOSE));
    expect(screen.getByRole("alert").textContent).toContain("Sem conexão com o app.");
  });

  it("shows the privacy notice first when nobody accepted it, and asks again after", async () => {
    propose.mockResolvedValueOnce({ status: "privacy_required" });
    show();
    await click(button(PROPOSE));
    expect(dialog()!.textContent).toContain("O texto vai para o Google");
    expect(accept).not.toHaveBeenCalled();
    await click(button("Enviar para leitura"));
    expect(accept).toHaveBeenCalledTimes(1);
    expect(propose).toHaveBeenCalledTimes(2);
    expect(notice()).toBeTruthy();
  });
});

describe("the proposal", () => {
  it("fills an untouched form without asking, with the notice in focus and nothing saved", async () => {
    show();
    await click(button(PROPOSE));
    expect(dialog()).toBeNull();
    expect(propose).toHaveBeenCalledWith("c");
    expect(notice()!.textContent).toContain('Proposta da IA. Nada foi salvo. Confira cada campo marcado com “Confira”');
    expect(document.activeElement).toBe(notice());
    expect(field("Média para aprovar").value).toBe("5,0");
    expect(field("Peso (%)", component("P1")).value).toBe("60");
    expect(field("Peso (%)", component("Listas")).value).toBe("");
    expect(save).not.toHaveBeenCalled();
  });

  it("shows what the AI said as plain text", async () => {
    show();
    await click(button(PROPOSE));
    expect(notice()!.textContent).toContain("A IA disse: Não fica claro o peso das <b>listas</b>.");
    expect(notice()!.querySelector("b")).toBeNull();
  });

  it('says "Confira" and why, only on the uncertain fields', async () => {
    show();
    await click(button(PROPOSE));
    expect(flags(component("P1"))).toBe(0);
    expect(flags(component("Listas"))).toBe(2);
    const weight = field("Peso (%)", component("Listas"));
    const described = weight.getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)!.textContent);
    expect(described).toEqual(['O plano diz "peso 4". Digite o peso em %.']);
    expect(component("Listas").textContent).toContain("2 avaliações parecem ser deste componente (Lista 1, Lista 2).");
    expect(screen.getByText("O plano não diz se vale para a menor nota também.")).toBeTruthy();
  });

  it("drops the flag of a field once the student changes it, or links an assessment", async () => {
    show();
    await click(button(PROPOSE));
    type(field("Peso (%)", component("Listas")), "40");
    expect(flags(component("Listas"))).toBe(1);
    await click(button("Ligar avaliação", component("Listas")));
    await click(await screen.findByRole("menuitem", { name: "Lista 1" }));
    expect(flags(component("Listas"))).toBe(0);
    await click(button("Prova que faltei"));
    expect(screen.queryByText("O plano não diz se vale para a menor nota também.")).toBeNull();
    expect(notice()).toBeTruthy(); // still an unsaved proposal
  });

  it("goes back to what was there before, typing included", async () => {
    show();
    type(field("Média para aprovar"), "7,5");
    await click(button(PROPOSE));
    await click(button("Trocar"));
    expect(field("Média para aprovar").value).toBe("5,0");
    await click(button("Voltar ao que estava antes"));
    expect(notice()).toBeNull();
    expect(field("Média para aprovar").value).toBe("7,5");
    expect(screen.queryByRole("listitem", { name: "Componente Listas" })).toBeNull();
    expect(flags()).toBe(0);
  });

  it("is saved by the same action as always", async () => {
    show();
    await click(button(PROPOSE));
    type(field("Peso (%)", component("Listas")), "40");
    await click(button("Salvar regra"));
    expect(save).not.toHaveBeenCalled(); // the mode of the substitute is missing
    await click(button("Prova que faltei"));
    await click(button("Salvar regra"));
    expect(save).toHaveBeenCalledTimes(1);
    const [courseId, { rule, links }] = save.mock.calls[0] as [string, { rule: { passingGrade: number; components: { id: string }[] }; links: { leafLinks: object } }];
    expect([courseId, rule.passingGrade]).toEqual(["c", 5]);
    expect(links.leafLinks).toEqual({ [rule.components[0].id]: "P1" });
  });

  it("fills every part of a full rule", async () => {
    propose.mockResolvedValue(proposed(response(JSON.parse(gradingRuleReplies.good))));
    show({ minimumAttendance: 0.75, assessments: ["P1", "P2", "Lista 1", "Lista 2"].map(assessment) });
    await click(button(PROPOSE));
    expect(flags()).toBe(0);
    await click(button("Salvar regra"));
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe("the question before replacing", () => {
  const QUESTION = "Trocar o que está na tela pela proposta da IA?";

  it("comes before the call when there is a saved rule or something typed", async () => {
    show({ isDefaultRule: false });
    await click(button(PROPOSE));
    expect(dialog()!.textContent).toContain(QUESTION);
    expect(propose).not.toHaveBeenCalled();
    await click(button("Cancelar"));
    expect(propose).not.toHaveBeenCalled();
    cleanup();

    show();
    type(field("Notas de 0 a"), "100");
    await click(button(PROPOSE));
    await click(button("Trocar"));
    expect(propose).toHaveBeenCalledTimes(1);
    expect(field("Notas de 0 a").value).toBe("10");
  });

  it("comes with the answer when the student typed during the call", async () => {
    let answer: (value: RuleProposalAnswer) => void = () => undefined;
    propose.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    show();
    await click(button(PROPOSE));
    type(field("Média para aprovar"), "7,0");
    await act(async () => answer(proposed(PROPOSAL)));
    expect(dialog()!.textContent).toContain(QUESTION);
    expect(field("Média para aprovar").value).toBe("7,0");
    await click(button("Trocar"));
    expect(propose).toHaveBeenCalledTimes(1); // the answer in hand, no new call
    expect(field("Média para aprovar").value).toBe("5,0");
    await click(button("Voltar ao que estava antes"));
    expect(field("Média para aprovar").value).toBe("7,0");
  });

  it("does not come for an untouched form", async () => {
    show();
    await click(button(PROPOSE));
    expect(dialog()).toBeNull();
  });
});

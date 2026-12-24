// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gradingRuleResponseSchema } from "@/ai/grading-rule";
import { SyllabusReview } from "@/components/readings/syllabus-review";
import type { ExistingAssessment, SyllabusReviewItem, WorkloadReviewState } from "@/domain/reading-review";
import type { CourseDataState } from "@/domain/reading-course";
import type { PlanRule } from "@/domain/reading-rule";
import { browserWarns } from "../../helpers/leaving";
import { contentSizedGrids } from "../../helpers/narrow-grids";

const confirm = vi.fn();
vi.mock("@/actions/readings", () => ({
  confirmReadingAction: (...args: unknown[]) => confirm(...args),
  discardReadingAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  confirm.mockReset();
});

const term = { startDate: "2027-02-01", endDate: "2027-06-30" };
const item = (key: string, values: Partial<SyllabusReviewItem>): SyllabusReviewItem => ({
  key,
  included: true,
  accepted: false,
  resolution: null,
  name: key,
  kind: "exam",
  dateText: "15/04",
  weightText: "30%",
  page: 2,
  ...values,
});

const noWorkload: WorkloadReviewState = { text: null, page: null, flags: [], value: "", accepted: false };

const noCourseData: CourseDataState = {
  professor: { value: "", resolution: null, source: { type: "absent" } },
  minimumAttendance: { value: "", resolution: null, source: { type: "absent" } },
};
const nothingTyped = { professor: { value: "", resolution: null }, minimumAttendance: { value: "", resolution: null } };

function renderReview(
  items: SyllabusReviewItem[],
  { isPdf = true, workload = {}, courseHours = null, courseProfessor = null, courseAttendance = null, courseData = {}, existing = {}, savedRule = false, planRule = null }: { planRule?: PlanRule | null; savedRule?: boolean; existing?: Record<string, ExistingAssessment[]>; isPdf?: boolean; workload?: Partial<WorkloadReviewState>; courseHours?: number | null; courseProfessor?: string | null; courseAttendance?: number | null; courseData?: Partial<CourseDataState> } = {},
) {
  return render(
    <SyllabusReview
      jobId="job-1"
      file={{ id: "m1", name: "plano.pdf", isPdf }}
      term={term}
      courses={[
        { id: "c1", name: "Cálculo I", workloadHours: courseHours, professor: courseProfessor, minimumAttendance: courseAttendance, hasSavedRule: savedRule, hasRule: savedRule },
        { id: "c2", name: "Física", professor: null, workloadHours: null, minimumAttendance: null, hasSavedRule: false, hasRule: false },
      ]}
      existing={existing}
      initialCourseId="c1"
      courseFlags={[]}
      initialItems={items}
      initialWorkload={{ ...noWorkload, ...workload }}
      initialCourseData={{ ...noCourseData, ...courseData }}
      planRule={planRule}
    />,
  );
}

const confirmButton = () => screen.getByRole("button", { name: /^Confirmar/ });
const row = (name: string) => screen.getByRole("listitem", { name });

describe("SyllabusReview", () => {
  it("blocks Confirmar while a [!] is open, and releases it once every one is resolved", () => {
    renderReview([
      item("P1", {}),
      item("T1", { kind: "assignment", weightText: "peso 3" }),
      item("P2", { dateText: "10/10/2027", page: 5 }),
    ]);
    expect(screen.getByText("2 itens para conferir")).toBeTruthy();
    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
    expect(confirmButton().textContent).toContain("Confirmar 3 itens");
    expect(screen.getByText(/Resolva 2 itens marcados com \[!\]/)).toBeTruthy();
    fireEvent.click(confirmButton());
    expect(confirm).not.toHaveBeenCalled();

    // An optional mark ("peso 3"): "Está certo assim" is offered.
    fireEvent.click(within(row("T1")).getByRole("button", { name: "Corrigir T1" }));
    fireEvent.click(screen.getByRole("button", { name: "Está certo assim" }));
    expect(within(row("T1")).getByText("Conferido por você")).toBeTruthy();

    // A date outside the term blocks: no "Está certo assim"; discard it.
    fireEvent.click(within(row("P2")).getByRole("button", { name: "Corrigir P2" }));
    expect(screen.queryByRole("button", { name: "Está certo assim" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descartar item" }));
    expect(screen.queryByRole("listitem", { name: "P2" })).toBeNull();

    expect(screen.getByText("Tudo conferido")).toBeTruthy();
    expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    expect(confirmButton().textContent).toContain("Confirmar 2 itens");
    fireEvent.click(confirmButton());
    expect(confirm).toHaveBeenCalledWith("job-1", {
      courseId: "c1",
      workload: "",
      ...nothingTyped,
      items: [
        { name: "P1", kind: "exam", date: "2027-04-15", weight: "30", page: 2, resolution: null },
        { name: "T1", kind: "assignment", date: "2027-04-15", weight: "", page: 2, resolution: null },
      ],
      rule: null,
    });
  });

  it("re-marks a correction with the same rules: a date moved into the term clears the [!]", () => {
    renderReview([item("P2", { dateText: "10/10/2027" })]);
    fireEvent.click(screen.getByRole("button", { name: "Corrigir P2" }));
    const form = screen.getByRole("form", { name: "Corrigir P2" });
    fireEvent.change(within(form).getByLabelText("Data"), { target: { value: "20/05/2027" } });
    fireEvent.click(within(form).getByRole("button", { name: "Salvar correção" }));
    expect(screen.getByText("Tudo conferido")).toBeTruthy();
    expect(within(row("P2")).getByText(/20\/05\/2027/)).toBeTruthy();
  });

  it("refuses a weight that is not a number before saving the correction", () => {
    renderReview([item("P1", { weightText: "peso 3" })]);
    fireEvent.click(screen.getByRole("button", { name: "Corrigir P1" }));
    fireEvent.change(screen.getByLabelText("Peso (%)"), { target: { value: "trinta" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar correção" }));
    expect(screen.getByText("Informe o peso em %, maior que 0 e até 100 (ex.: 30).")).toBeTruthy();
    expect(screen.getByText("1 item para conferir")).toBeTruthy();
  });

  it("a left-out item stops blocking and is not sent", () => {
    renderReview([item("P1", {}), item("P2", { dateText: "10/10/2027" })]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Incluir P2" }));
    expect(within(row("P2")).getByText("Fora da confirmação.")).toBeTruthy();
    expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    expect(confirmButton().textContent).toContain("Confirmar 1 item");
  });

  it("p. N moves the PDF frame to that page", () => {
    renderReview([item("P1", { page: 4 })]);
    const frame = () => screen.getByTitle("Arquivo: plano.pdf") as HTMLIFrameElement;
    expect(frame().getAttribute("src")).toBe("/api/materials/m1/file");
    fireEvent.click(screen.getByRole("button", { name: "p. 4" }));
    expect(frame().getAttribute("src")).toBe("/api/materials/m1/file#page=4");
    // Below the desktop width there is no frame: the same tag opens the page.
    expect(screen.getByRole("link", { name: "p. 4" }).getAttribute("href")).toBe("/api/materials/m1/file#page=4");
  });

  describe("professor and minimum attendance", () => {
    const read: CourseDataState = {
      professor: { value: "Ana Exemplo", resolution: null, source: { type: "copied", text: "Ana Exemplo", page: null } },
      minimumAttendance: {
        value: "75",
        resolution: null,
        source: { type: "computed", text: "Reprovado com mais de 25% de faltas.", page: 4, absences: "25" },
      },
    };
    const professor = () => screen.getByLabelText("Professor(a)") as HTMLInputElement;
    const attendance = () => screen.getByLabelText("Presença mínima (%)") as HTMLInputElement;
    const sent = () => confirm.mock.calls[0][1];

    it("shows what was read with the text of the plan, and sends what the student left", () => {
      renderReview([item("P1", {})], { courseData: read });
      expect([professor().value, attendance().value]).toEqual(["Ana Exemplo", "75"]);
      const box = within(screen.getByRole("region", { name: "Dados da disciplina" }));
      expect(box.getByText("No plano: “Reprovado com mais de 25% de faltas.”")).toBeTruthy();
      expect(box.getByText("Conta do app: 100% − 25% de faltas.")).toBeTruthy();
      expect(box.getAllByText("p. 4").length).toBeGreaterThan(0);
      fireEvent.change(attendance(), { target: { value: "80" } });
      fireEvent.click(confirmButton());
      expect(sent()).toMatchObject({
        professor: { value: "Ana Exemplo", resolution: null },
        minimumAttendance: { value: "80", resolution: null },
      });
    });

    it("empty when the plan says nothing: does not block", () => {
      renderReview([item("P1", {})]);
      expect([professor().value, attendance().value]).toEqual(["", ""]);
      expect(screen.getByText("O plano não informa a presença mínima.")).toBeTruthy();
      expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    });

    it("a different value of the course blocks until the student chooses; typing asks again", () => {
      renderReview([item("P1", {})], { courseData: read, courseProfessor: "Bia Teste", courseAttendance: 0.7 });
      expect(screen.getByText("2 itens para conferir")).toBeTruthy();
      expect(screen.getByText("Escolha o que vale em Professor(a). Escolha o que vale em Presença mínima.")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Manter Bia Teste" }));
      fireEvent.click(screen.getByRole("button", { name: "Usar 75%" }));
      expect(screen.getByText("Tudo conferido")).toBeTruthy();
      fireEvent.change(attendance(), { target: { value: "80" } });
      expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(screen.getByRole("button", { name: "Usar 80%" }));
      fireEvent.click(confirmButton());
      expect(sent()).toMatchObject({
        professor: { value: "Ana Exemplo", resolution: "keep" },
        minimumAttendance: { value: "80", resolution: "plan" },
      });
    });

    it("the same value asks nothing, and another course compares again", () => {
      renderReview([item("P1", {})], { courseData: read, courseProfessor: "ana exemplo", courseAttendance: 0.75 });
      expect(screen.queryByRole("group", { name: /^Qual vale/ })).toBeNull();
      expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    });

    it("an invalid value blocks and says why", () => {
      renderReview([item("P1", {})], { courseData: read });
      fireEvent.change(attendance(), { target: { value: "120" } });
      expect(screen.getByRole("alert").textContent).toContain("de 0 a 100");
      expect(screen.getByText("Corrija o campo Presença mínima.")).toBeTruthy();
    });

    it("may be all there is to confirm", () => {
      renderReview([], { courseData: read });
      expect(confirmButton().textContent).toContain("Confirmar dados da disciplina");
      expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    });
  });

  describe("workload", () => {
    const field = () => screen.getByLabelText("Carga horária (horas)") as HTMLInputElement;
    const unread = { text: "4 créditos", page: 1, flags: [{ code: "workload_unrecognized" as const, message: 'Não reconhecida: "4 créditos".' }] };

    it("shows the hours read, the copied text and the page, and sends the edited value", () => {
      renderReview([item("P1", {})], { workload: { text: "60 horas-aula", page: 7, value: "60" } });
      expect(field().value).toBe("60");
      expect(screen.getByText("No plano: “60 horas-aula”.")).toBeTruthy();
      expect(screen.getByRole("button", { name: "p. 7" })).toBeTruthy();
      fireEvent.change(field(), { target: { value: "72" } });
      fireEvent.click(confirmButton());
      expect(confirm.mock.calls[0][1]).toMatchObject({ workload: "72" });
    });

    it("an unrecognized text is a [!] that blocks until hours are typed", () => {
      renderReview([item("P1", {})], { workload: unread });
      expect(screen.getByText("1 item para conferir")).toBeTruthy();
      expect(screen.getByText('Não reconhecida: "4 créditos".')).toBeTruthy();
      expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
      fireEvent.change(field(), { target: { value: "60" } });
      expect(screen.getByText("Tudo conferido")).toBeTruthy();
      expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    });

    it("the [!] can also be accepted empty", () => {
      renderReview([item("P1", {})], { workload: unread });
      fireEvent.click(screen.getByRole("button", { name: "Deixar sem carga horária" }));
      expect(screen.getByText("Conferido por você")).toBeTruthy();
      fireEvent.click(confirmButton());
      expect(confirm.mock.calls[0][1]).toMatchObject({ workload: "" });
    });

    it("refuses what is not whole hours", () => {
      renderReview([item("P1", {})]);
      fireEvent.change(field(), { target: { value: "60,5" } });
      expect(screen.getByRole("alert").textContent).toContain("um número inteiro");
      expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
    });

    it("says that a different workload of the course stays", () => {
      renderReview([item("P1", {})], { workload: { text: "60 h", page: 1, value: "60" }, courseHours: 45 });
      expect(screen.queryByLabelText("Carga horária (horas)")).toBeNull();
      expect(screen.getByText("A disciplina já tem 45 h de carga horária, diferente do plano. Confirmar mantém as 45 h.")).toBeTruthy();
      expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
    });
  });

  describe("assessments the course already has", () => {
    const has = (name: string, fields: Partial<ExistingAssessment> = {}): ExistingAssessment => ({
      id: name,
      name,
      kind: "exam",
      date: "2027-04-15",
      weight: 0.3,
      hasGrade: false,
      role: "regular",
      ...fields,
    });
    const four = () =>
      renderReview([item("P1", {}), item("P2", {}), item("Lista 1", {}), item("P3", { page: 5 })], {
        existing: { c1: [has("P1", { date: null }), has("P2", { date: "2027-05-20" }), has("Lista 1")] },
      });
    const choices = (name: string) => within(row(name)).getByRole("group", { name: `Qual vale em ${name}` });
    const choose = (name: string, label: string) => fireEvent.click(within(choices(name)).getByRole("button", { name: label }));

    it("shows one of each kind, and what is new", () => {
      four();
      expect(screen.getByText("4 avaliações no plano: 2 já existem, 1 igual e 1 nova.")).toBeTruthy();
      expect(screen.getByText("1 item para conferir")).toBeTruthy();

      const fill = within(row("P1"));
      expect(fill.getByText("Já existe")).toBeTruthy();
      expect(fill.getByText("sem data")).toBeTruthy();
      expect(fill.getByText("30% · igual")).toBeTruthy();
      expect(fill.getByText(/^O plano só preenche o que estava vazio\./)).toBeTruthy();
      expect(fill.queryByRole("group")).toBeNull();

      const conflict = within(row("P2"));
      expect(conflict.getByText("Confira")).toBeTruthy();
      expect(conflict.getByText("A data do plano é diferente da que está na disciplina. Escolha qual vale:")).toBeTruthy();
      // Nothing is preselected.
      expect(conflict.getAllByRole("button", { pressed: false }).map((button) => button.textContent)).toEqual([
        "Manter 20/05/2027",
        "Usar 15/04/2027 do plano",
      ]);

      const same = within(row("Lista 1"));
      expect(same.getByText("Já cadastrada, igual ao plano")).toBeTruthy();
      expect(same.getByText("Nada a fazer.")).toBeTruthy();
      const box = same.getByRole("checkbox") as HTMLInputElement;
      expect([box.checked, box.disabled]).toEqual([false, true]);

      expect(within(row("P3")).getByText("Nova")).toBeTruthy();
    });

    it("choosing releases Confirmar, and only what has something to do is sent", () => {
      four();
      expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
      expect(screen.getByText("Escolha o que vale em 1 avaliação que já existe.")).toBeTruthy();
      choose("P2", "Usar 15/04/2027 do plano");
      expect(screen.getByText("Tudo conferido")).toBeTruthy();
      expect(within(row("P2")).getByText("Já existe")).toBeTruthy();
      expect(within(choices("P2")).getByRole("button", { pressed: true }).textContent).toBe("Usar 15/04/2027 do plano");
      expect(confirmButton().textContent).toContain("Confirmar 3 itens");
      fireEvent.click(confirmButton());
      expect(confirm.mock.calls[0][1].items.map((sent: { name: string; resolution: string | null }) => [sent.name, sent.resolution])).toEqual([
        ["P1", null],
        ["P2", "plan"],
        ["P3", null],
      ]);
    });

    describe("a plan equal to the course", () => {
      const equal = (workload: Partial<WorkloadReviewState>, courseHours: number | null = null) =>
        renderReview([item("P1", {})], { existing: { c1: [has("P1")] }, workload, courseHours });
      const nothing = "Nada para salvar: tudo já está cadastrado. Você pode descartar a leitura.";

      it("confirms the workload alone", () => {
        equal({ text: "60 h", value: "60" });
        expect(confirmButton().textContent).toContain("Confirmar carga horária");
        expect(confirmButton().getAttribute("aria-disabled")).toBeNull();
        fireEvent.click(confirmButton());
        expect(confirm).toHaveBeenCalledWith("job-1", { courseId: "c1", workload: "60", ...nothingTyped, items: [], rule: null });
      });

      it("has nothing to save when the course has a workload, or the field is empty", () => {
        equal({ text: "60 h", value: "60" }, 45);
        expect(screen.getByText(nothing)).toBeTruthy();
        expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
        cleanup();
        equal({});
        expect(screen.getByText(nothing)).toBeTruthy();
      });

      it("an invalid workload blocks as a mark", () => {
        equal({ text: "60 h", value: "60,5" });
        expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
        expect(screen.queryByText(nothing)).toBeNull();
      });
    });

    it("an error of the server lands on the right item, past the equal one", async () => {
      confirm.mockResolvedValue({ ok: false, reason: "invalid", form: null, items: { 2: "Falhou aqui." } });
      four();
      choose("P2", "Manter 20/05/2027");
      fireEvent.click(confirmButton());
      expect(await within(row("P3")).findByText("Falhou aqui.")).toBeTruthy();
    });

    it("more than one difference has one choice, and the weight warns about the grade", () => {
      renderReview([item("P1", { kind: "assignment", weightText: "40%", dateText: "20/04" })], {
        existing: { c1: [has("p1", { hasGrade: true })] },
      });
      expect(
        screen.getByText("A data, o peso e o tipo do plano são diferentes dos que estão na disciplina. Escolha qual vale:"),
      ).toBeTruthy();
      expect(screen.getByText("O peso muda a sua média.")).toBeTruthy();
      choose("P1", "Usar o do plano");
      expect(screen.getByText("O peso muda a sua média.")).toBeTruthy();
      choose("P1", "Manter o que está");
      expect(screen.queryByText("O peso muda a sua média.")).toBeNull();
    });

    it("with a saved rule, the weight only counts if the rule uses it", () => {
      const text = "Este peso só vale se a regra da disciplina o usar. Confira a regra em Notas.";
      renderReview([item("P1", { weightText: "40%", dateText: "20/04" })], {
        existing: { c1: [has("p1", { hasGrade: true })] },
        savedRule: true,
      });
      expect(screen.getByText(text)).toBeTruthy();
      expect(screen.queryByText("O peso muda a sua média.")).toBeNull();
      choose("P1", "Manter o que está");
      expect(screen.queryByText(text)).toBeNull();
    });

    it("another course compares again and clears the choices", async () => {
      renderReview([item("P2", {})], {
        existing: { c1: [has("P2", { weight: 0.4 })], c2: [has("P2", { weight: 0.2 })] },
      });
      choose("P2", "Manter 40%");
      expect(screen.getByText("Tudo conferido")).toBeTruthy();
      fireEvent.click(screen.getByRole("combobox", { name: "Disciplina do plano" }));
      const option = await screen.findByRole("option", { name: "Física" });
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
      expect(await screen.findByRole("button", { name: "Manter 20%" })).toBeTruthy();
      expect(within(choices("P2")).queryByRole("button", { pressed: true })).toBeNull();
      expect(screen.getByText("1 item para conferir")).toBeTruthy();
    });

    it("correcting the value read compares again", () => {
      renderReview([item("P2", { weightText: "40%" })], { existing: { c1: [has("P2")] } });
      fireEvent.click(screen.getByRole("button", { name: "Corrigir P2" }));
      fireEvent.change(screen.getByLabelText("Peso (%)"), { target: { value: "30" } });
      fireEvent.click(screen.getByRole("button", { name: "Salvar correção" }));
      expect(within(row("P2")).getByText("Já cadastrada, igual ao plano")).toBeTruthy();
      expect(screen.getByText(/^Nada para salvar:/)).toBeTruthy();
    });
  });

  it("shows what the AI read as text, never as HTML", () => {
    renderReview([item("<b>P1</b>", {})]);
    expect(screen.getAllByText("<b>P1</b>").length).toBeGreaterThan(0);
    expect(document.querySelector("b")).toBeNull();
  });
});

it("a long course name cannot widen the page on a phone", () => {
  const { container } = renderReview([item("P1", {})]);
  expect(contentSizedGrids(screen.getByRole("combobox", { name: "Disciplina do plano" }), container)).toEqual([]);
});

describe("leaving without confirming", () => {
  it("warns about anything changed, and stops when it is changed back", () => {
    renderReview([item("P1", {})]);
    expect(browserWarns()).toBe(false);
    const include = screen.getByRole("checkbox", { name: "Incluir P1" });
    fireEvent.click(include);
    expect(browserWarns()).toBe(true);
    fireEvent.click(include);
    expect(browserWarns()).toBe(false);
  });

  it("warns about the workload", () => {
    renderReview([item("P1", {})], { workload: { text: "60 h", value: "60" } });
    expect(browserWarns()).toBe(false);
    fireEvent.change(screen.getByLabelText("Carga horária (horas)"), { target: { value: "64" } });
    expect(browserWarns()).toBe(true);
  });

  it("counts what is typed in an open correction, not opening it", () => {
    renderReview([item("P1", {})]);
    fireEvent.click(screen.getByRole("button", { name: "Editar P1" }));
    expect(browserWarns()).toBe(false);
    fireEvent.change(screen.getByLabelText("Peso (%)"), { target: { value: "35" } });
    expect(browserWarns()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(browserWarns()).toBe(false);
  });
});

describe("Como a média é calculada", () => {
  const plan = (rule: object | null, more: Partial<PlanRule> = {}): PlanRule => ({
    response: rule && gradingRuleResponseSchema.parse({ scaleText: "0 a 10", passingText: "6,0", ...rule }),
    reason: null,
    notes: null,
    contradictions: [],
    text: { text: "MF = 0,6 P1 + 0,4 <b>T1</b>", page: 3 },
    names: ["P1", "T1"],
    ...more,
  });
  const half = { components: [{ name: "Provas", weightText: "0,6", items: [{ name: "P1" }] }, { name: "Trabalhos", weightText: "0,4", items: [{ name: "T1" }] }] };
  const two = () => [item("a0", { name: "P1", weightText: null }), item("a1", { name: "T1", kind: "assignment", weightText: null })];
  const section = () => within(screen.getByRole("region", { name: "Como a média é calculada" }));
  const box = () => section().getByRole<HTMLInputElement>("checkbox", { name: "Usar esta regra" });
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

  it("comes marked when it is complete, shows each part and goes with the confirmation", () => {
    renderReview(two(), { planRule: plan(half) });
    expect(box().checked).toBe(true);
    expect(section().getAllByRole("listitem").map((line) => line.textContent)).toEqual(["ProvasP160%", "TrabalhosT140%"]);
    expect(within(row("P1")).getByText(/peso pela regra/)).toBeTruthy(); // and no "sem peso" to resolve
    expect(browserWarns()).toBe(false);
    click("Confirmar 2 itens e a regra");
    const sent = confirm.mock.calls[0][1].rule;
    expect(sent.replaces).toBe(false);
    expect(Object.values(sent.links.leafLinks)).toEqual(["new:0", "new:1"]);
  });

  it("unmarked, nothing of it is sent and the assessments ask for their weight again", () => {
    renderReview(two(), { planRule: plan(half) });
    fireEvent.click(box());
    expect(browserWarns()).toBe(true);
    expect(confirmButton().textContent).toBe("Confirmar 2 itens");
    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
  });

  it("comes unmarked when the course has a rule, and says that marking replaces it", () => {
    renderReview(two(), { planRule: plan(half), savedRule: true });
    expect(box().checked).toBe(false);
    expect(section().getByText("A disciplina já tem uma regra salva. Marcar substitui a atual.")).toBeTruthy();
    fireEvent.click(box());
    expect(section().getByText("Confirmar substitui a regra que a disciplina já tem.")).toBeTruthy();
    click("Confirmar 2 itens e a regra");
    expect(confirm.mock.calls[0][1].rule.replaces).toBe(true);
  });

  it("with a weight missing: unmarked, and marking it blocks with the reason", () => {
    renderReview(two(), { planRule: plan({ components: [{ name: "Provas", items: [{ name: "P1" }] }, half.components[1]] }) });
    expect(box().checked).toBe(false);
    fireEvent.click(box());
    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText(/^Falta preencher a regra de média/)).toBeTruthy();
  });

  it("a formula that does not fit: the reason and the text, as text; no box", () => {
    renderReview(two(), { planRule: plan(null, { reason: "A regra deste plano não cabe no modelo do app: média geométrica.", contradictions: ["São <i>4</i> trabalhos e depois 5."] }) });
    expect(section().queryByRole("checkbox")).toBeNull();
    expect(section().queryByRole("button", { name: "Ajustar a regra" })).toBeNull();
    expect(section().getByText(/média geométrica/)).toBeTruthy();
    expect(section().getByText("MF = 0,6 P1 + 0,4 <b>T1</b>")).toBeTruthy();
    expect(section().getByText("O plano se contradiz: São <i>4</i> trabalhos e depois 5.")).toBeTruthy();
    expect(document.querySelector("b, i")).toBeNull();
  });

  describe("Ajustar a regra", () => {
    const weight = () => within(screen.getByRole("listitem", { name: "Componente Provas" })).getByLabelText("Peso (%)");

    it("opens in the place of the review, keeps what was done there, and gives the rule back", () => {
      renderReview(two(), { planRule: plan(half) });
      click("Editar P1");
      fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Prova 1" } });
      click("Salvar correção");
      click("Editar T1");
      fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Entrega" } });
      click("Ajustar a regra");
      expect(document.activeElement?.textContent).toBe("Ajustar a regra");
      expect(screen.queryByRole("region", { name: "Como a média é calculada" })).toBeNull();
      expect(screen.getByRole("button", { name: "Desligar Prova 1" })).toBeTruthy();
      fireEvent.change(weight(), { target: { value: "50" } });
      click("Usar esta regra");

      expect(section().getAllByRole("listitem")[0].textContent).toBe("ProvasProva 150%");
      expect(section().getByText("Os pesos da regra somam 90%, não 100%.")).toBeTruthy();
      expect(box().checked).toBe(true);
      expect(document.activeElement).toBe(section().getByRole("button", { name: "Ajustar a regra" }));
      expect(screen.getByLabelText<HTMLInputElement>("Nome").value).toBe("Entrega"); // still typing it
      expect(confirm).not.toHaveBeenCalled();
    });

    it("asks before dropping the adjustments, and leaving the page asks too", () => {
      renderReview(two(), { planRule: plan(half) });
      click("Ajustar a regra");
      expect(browserWarns()).toBe(false);
      fireEvent.change(weight(), { target: { value: "50" } });
      expect(browserWarns()).toBe(true);
      click("Voltar para a revisão");
      expect(screen.getByRole("alertdialog", { name: "Descartar os ajustes da regra?" })).toBeTruthy();
      click("Descartar ajustes");
      expect(section().getAllByRole("listitem")[0].textContent).toBe("ProvasP160%");
      expect(browserWarns()).toBe(false);
    });

    it("does not give back a rule with an empty field", () => {
      renderReview(two(), { planRule: plan(half) });
      click("Ajustar a regra");
      fireEvent.change(weight(), { target: { value: "" } });
      click("Usar esta regra");
      expect(document.activeElement).toBe(weight());
      expect(weight().getAttribute("aria-invalid")).toBe("true");
    });
  });

  it("an item left out leaves the rule, and comes back to it", () => {
    renderReview(two(), { planRule: plan(half) });
    const include = screen.getByRole("checkbox", { name: "Incluir T1" });
    fireEvent.click(include);
    expect(section().getAllByRole("listitem")[1].textContent).toContain("nenhuma avaliação ligada");
    fireEvent.click(include);
    expect(section().getAllByRole("listitem")[1].textContent).toBe("TrabalhosT140%");
  });
});

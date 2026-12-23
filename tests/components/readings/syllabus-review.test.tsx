// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyllabusReview } from "@/components/readings/syllabus-review";
import type { ExistingAssessment, SyllabusReviewItem, WorkloadReviewState } from "@/domain/reading-review";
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

function renderReview(
  items: SyllabusReviewItem[],
  { isPdf = true, workload = {}, courseHours = null, existing = {}, savedRule = false }: { savedRule?: boolean; existing?: Record<string, ExistingAssessment[]>; isPdf?: boolean; workload?: Partial<WorkloadReviewState>; courseHours?: number | null } = {},
) {
  return render(
    <SyllabusReview
      jobId="job-1"
      file={{ id: "m1", name: "plano.pdf", isPdf }}
      term={term}
      courses={[
        { id: "c1", name: "Cálculo I", workloadHours: courseHours, hasSavedRule: savedRule },
        { id: "c2", name: "Física", workloadHours: null, hasSavedRule: false },
      ]}
      existing={existing}
      initialCourseId="c1"
      courseFlags={[]}
      initialItems={items}
      initialWorkload={{ ...noWorkload, ...workload }}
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
      items: [
        { name: "P1", kind: "exam", date: "2027-04-15", weight: "30", page: 2, resolution: null },
        { name: "T1", kind: "assignment", date: "2027-04-15", weight: "", page: 2, resolution: null },
      ],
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
        expect(confirm).toHaveBeenCalledWith("job-1", { courseId: "c1", workload: "60", items: [] });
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

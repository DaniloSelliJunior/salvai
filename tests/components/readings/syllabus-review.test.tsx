// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SyllabusReview } from "@/components/readings/syllabus-review";
import type { SyllabusReviewItem, WorkloadReviewState } from "@/domain/reading-review";

const confirm = vi.fn();
vi.mock("@/actions/readings", () => ({
  confirmReadingAction: (...args: unknown[]) => confirm(...args),
  discardReadingAction: vi.fn(),
}));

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
  { isPdf = true, workload = {}, courseHours = null }: { isPdf?: boolean; workload?: Partial<WorkloadReviewState>; courseHours?: number | null } = {},
) {
  return render(
    <SyllabusReview
      jobId="job-1"
      file={{ id: "m1", name: "plano.pdf", isPdf }}
      term={term}
      courses={[{ id: "c1", name: "Cálculo I", workloadHours: courseHours }]}
      existing={{ c1: [] }}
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

  it("shows what the AI read as text, never as HTML", () => {
    renderReview([item("<b>P1</b>", {})]);
    expect(screen.getAllByText("<b>P1</b>").length).toBeGreaterThan(0);
    expect(document.querySelector("b")).toBeNull();
  });
});

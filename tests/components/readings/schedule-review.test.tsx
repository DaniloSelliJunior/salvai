// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ScheduleReview } from "@/components/readings/schedule-review";
import type { ScheduleReviewItem } from "@/domain/reading-review";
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
const slot = (key: string, values: Partial<ScheduleReviewItem>): ScheduleReviewItem => ({
  key,
  included: true,
  accepted: false,
  courseName: "Cálculo I",
  courseId: "c1",
  newCourse: null,
  weekday: 1,
  startText: "08:00",
  endText: "10:00",
  location: null,
  page: null,
  ...values,
});

const physics = { courseName: "Física I", courseId: null, newCourse: "fisica i" };

function renderReview(items: ScheduleReviewItem[]) {
  return render(
    <ScheduleReview
      jobId="job-2"
      file={{ id: "m2", name: "horario.png", isPdf: false }}
      term={term}
      courses={[{ id: "c1", name: "Cálculo I" }]}
      existingSlots={[]}
      newCourses={[{ name: "Física I", nameKey: "fisica i", professor: "Profa. Ana" }]}
      initialItems={items}
      initialLinks={{ "fisica i": "new" }}
    />,
  );
}

const confirmButton = () => screen.getByRole("button", { name: /^Confirmar/ });
const row = (name: string) => screen.getByRole("listitem", { name });

describe("ScheduleReview", () => {
  it("marks conflicts and a slot without day as blocking, with no 'Está certo assim'", () => {
    renderReview([
      slot("s0", { weekday: 1, startText: "08:00", endText: "10:00" }),
      slot("s1", { weekday: 1, startText: "09:00", endText: "11:00" }),
      slot("s2", { ...physics, weekday: null, startText: "14:00", endText: "16:00" }),
    ]);
    expect(screen.getByText("3 itens para conferir")).toBeTruthy();
    expect(within(row("Cálculo I, item 1")).getByText(/Conflita com outro horário lido neste arquivo \(item 2\)/)).toBeTruthy();
    expect(confirmButton().getAttribute("aria-disabled")).toBe("true");
    expect(confirmButton().textContent).toContain("Confirmar 3 horários");

    fireEvent.click(screen.getByRole("button", { name: "Corrigir Cálculo I, item 2" }));
    expect(screen.queryByRole("button", { name: "Está certo assim" })).toBeNull();
    // Moving it to Tuesday clears the conflict of both items.
    fireEvent.change(screen.getByLabelText("Início"), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText("Fim"), { target: { value: "12:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar correção" }));
    expect(screen.getByText("1 item para conferir")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Corrigir Física I, item 3" }));
    expect(screen.queryByRole("button", { name: "Está certo assim" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Descartar item" }));

    expect(screen.getByText("Tudo conferido")).toBeTruthy();
    fireEvent.click(confirmButton());
    expect(confirm).toHaveBeenCalledWith("job-2", {
      links: { "fisica i": "new" },
      items: [
        { courseId: "c1", newCourse: null, weekday: 1, startTime: "08:00", endTime: "10:00", location: "" },
        { courseId: "c1", newCourse: null, weekday: 1, startTime: "10:00", endTime: "12:00", location: "" },
      ],
    });
  });

  it("proposes a new course without [!], and links it to an existing one when asked", async () => {
    renderReview([slot("s0", { ...physics, weekday: 3 })]);
    expect(screen.getByText("Tudo conferido")).toBeTruthy();
    expect(within(row("Física I, item 1")).getByText("disciplina nova")).toBeTruthy();

    const select = screen.getByLabelText("É uma que você já tem?");
    expect(select.textContent).toContain("Criar disciplina nova");
    fireEvent.click(select);
    // A real mouse click on the option: Base UI only takes a click that
    // started on the item (pointerdown first).
    const option = await screen.findByRole("option", { name: "Ligar a Cálculo I" });
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);

    expect(within(row("Física I, item 1")).queryByText("disciplina nova")).toBeNull();
    expect(within(row("Física I, item 1")).getByText(/ligada a Cálculo I/)).toBeTruthy();
    fireEvent.click(confirmButton());
    expect(confirm).toHaveBeenCalledWith("job-2", expect.objectContaining({ links: { "fisica i": "c1" } }));
  });

  it("an image says 'imagem' and shows the file in an <img> with alt text", () => {
    renderReview([slot("s0", {})]);
    expect(within(row("Cálculo I, item 1")).getByText("imagem")).toBeTruthy();
    expect(screen.getByAltText("Arquivo enviado: horario.png").getAttribute("src")).toBe("/api/materials/m2/file");
  });
});

it("a long course name cannot widen the page on a phone", () => {
  const { container } = renderReview([slot("s0", physics)]);
  expect(contentSizedGrids(screen.getByRole("combobox", { name: "É uma que você já tem?" }), container)).toEqual([]);
});

it("leaving warns about a changed item or a correction being typed, not about an open form", () => {
  renderReview([slot("s0", {}), slot("s1", { weekday: 2 })]);
  expect(browserWarns()).toBe(false);
  fireEvent.click(screen.getByRole("button", { name: "Editar Cálculo I, item 1" }));
  expect(browserWarns()).toBe(false);
  fireEvent.change(screen.getByLabelText("Local"), { target: { value: "Sala 2" } });
  expect(browserWarns()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(browserWarns()).toBe(false);
  fireEvent.click(screen.getByRole("checkbox", { name: "Incluir Cálculo I, item 2" }));
  expect(browserWarns()).toBe(true);
});

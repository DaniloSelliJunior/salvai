// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type MaterialWithReading, MaterialList } from "@/components/materials/material-list";
import { READING_REFRESH_MS } from "@/components/materials/reading-auto-refresh";
import type { MaterialReading } from "@/db/ai-jobs";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const readMaterial = vi.hoisted(() => vi.fn());
const cancelReading = vi.hoisted(() => vi.fn());
vi.mock("@/actions/readings", () => ({
  cancelReadingAction: cancelReading,
  dismissReadingAction: vi.fn(),
  retryReadingAction: vi.fn(),
  readMaterialAction: readMaterial,
}));

const materialActions = vi.hoisted(() => ({ renameMaterialAction: vi.fn(), moveMaterialAction: vi.fn(), deleteMaterialAction: vi.fn() }));
vi.mock("@/actions/materials", () => materialActions);

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
  readMaterial.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function material(reading: Omit<MaterialReading, "jobId"> | null, courseId: string | null = null): MaterialWithReading {
  const id = crypto.randomUUID();
  return {
    id,
    termId: "t1",
    courseId,
    originalName: "horario.png",
    mimeType: "image/png",
    sizeBytes: 2048,
    sha256: "x",
    uploadedAt: new Date(Date.UTC(2027, 1, 3, 15)),
    use: { assessments: 0, planRule: false },
    reading: reading && { jobId: `job-${id}`, ...reading },
  };
}

const courses = [{ id: "c1", name: "Cálculo" }];
const list = (...materials: MaterialWithReading[]) =>
  render(<MaterialList termId="t1" materials={materials} courses={courses} aiConfigured empty="Nada" />);

describe("MaterialList", () => {
  it("cancels a reading in the queue or running, in one click, and keeps the focus on the list", async () => {
    cancelReading.mockReset();
    const waiting = material({ status: "pending", flow: "schedule", error: null });
    const running = material({ status: "running", flow: "syllabus", error: null });
    const { rerender } = list(waiting, running, material({ status: "awaiting_review", flow: "syllabus", error: null }));
    const buttons = screen.getAllByRole("button", { name: "Cancelar leitura: horario.png" });
    expect(buttons).toHaveLength(2); // not in the one to review
    buttons[1].focus();
    await act(async () => fireEvent.click(buttons[1]));
    expect(cancelReading.mock.calls[0].slice(0, 2)).toEqual([running.reading!.jobId, false]);

    // What the server sends back: the same files, without that button.
    const after = [waiting, { ...running, reading: { ...running.reading!, status: "discarded" as const } }];
    rerender(<MaterialList termId="t1" materials={after} courses={courses} aiConfigured empty="Nada" />);
    act(() => vi.advanceTimersByTime(100));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Arquivos" }));
  });

  it("a reading that ends on its own does not take the focus", () => {
    const running = material({ status: "running", flow: "syllabus", error: null });
    const { rerender } = list(running);
    const after = [{ ...running, reading: { ...running.reading!, status: "awaiting_review" as const } }];
    rerender(<MaterialList termId="t1" materials={after} courses={courses} aiConfigured empty="Nada" />);
    act(() => vi.advanceTimersByTime(100));
    expect(document.activeElement).toBe(document.body);
  });

  it("shows the state of the latest reading, also to screen readers", () => {
    list(
      material({ status: "pending", flow: "schedule", error: null }),
      material({ status: "running", flow: "syllabus", error: null }),
      material({ status: "awaiting_review", flow: "syllabus", error: null }),
      material(null),
    );
    expect(screen.getByText("Na fila")).toBeTruthy();
    expect(screen.getByText("Lendo")).toBeTruthy();
    expect(screen.getByText("Para revisar")).toBeTruthy();
    expect(screen.getAllByText("Leitura do horário:", { exact: false })).toHaveLength(1);
  });

  it("explains a failed reading and links to the manual entry", () => {
    const error = "A leitura por IA ainda não está configurada.";
    list(
      material({ status: "failed", flow: "schedule", error }),
      material({ status: "failed", flow: "syllabus", error }, "c1"),
    );
    expect(screen.getAllByText("Falhou")).toHaveLength(2);
    expect(screen.getByText(`Leitura do horário: ${error}`)).toBeTruthy();
    const links = screen.getAllByRole("link", { name: "Cadastrar à mão: horario.png" }).map((a) => a.getAttribute("href"));
    // A file of the term goes to the list of courses; a course file, to the
    // assessments of its course.
    expect(links).toEqual(["/terms/t1#disciplinas", "/terms/t1/courses/c1/grades"]);
    // "Tentar de novo" puts it back in the queue; "Dispensar" hides it.
    expect(screen.getAllByRole("button", { name: "Tentar de novo: horario.png" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Dispensar: horario.png" })).toHaveLength(2);
  });

  it("links a reading awaiting review to its review screen", () => {
    const awaiting = material({ status: "awaiting_review", flow: "syllabus", error: null }, "c1");
    list(awaiting);
    expect(screen.getByText("A IA leu o plano de ensino. Confira antes de salvar.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Revisar: horario.png" }).getAttribute("href")).toBe(
      `/terms/t1/readings/job-${awaiting.id}`,
    );
  });

  it("refreshes the page while a reading is in the queue or running", () => {
    list(material({ status: "pending", flow: "schedule", error: null }));
    act(() => vi.advanceTimersByTime(READING_REFRESH_MS * 2));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does not refresh when no reading is active", () => {
    list(material({ status: "failed", flow: "schedule", error: null }), material(null));
    act(() => vi.advanceTimersByTime(READING_REFRESH_MS * 3));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("reading a stored file", () => {
  const readButtons = () => screen.queryAllByRole("button", { name: /^Ler / }).map((button) => button.textContent);
  const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

  it("offers the likely reading first: the plan in a course, the schedule in the term", () => {
    list(material(null, "c1"));
    expect(readButtons()).toEqual(["Ler plano de horario.png", "Ler horário de horario.png"]);
    cleanup();
    list(material(null));
    expect(readButtons()).toEqual(["Ler horário de horario.png", "Ler plano de horario.png"]);
    cleanup();
    // A plan is confirmed for a course: with none, there is nothing to do with it.
    render(<MaterialList termId="t1" materials={[material(null)]} courses={[]} aiConfigured empty="Nada" />);
    expect(readButtons()).toEqual(["Ler horário de horario.png"]);
  });

  it("offers it again after a reading that is over, not while one is open", () => {
    for (const status of ["pending", "running", "awaiting_review"] as const) {
      list(material({ status, flow: "syllabus", error: null }));
      expect(readButtons()).toEqual([]);
      expect(screen.queryByText("Na leitura, o arquivo vai para o Google.")).toBeNull();
      cleanup();
    }
    for (const status of ["failed", "completed", "discarded"] as const) {
      list(material({ status, flow: "syllabus", error: null }));
      expect(readButtons()).toHaveLength(2);
      expect(screen.getByText("Na leitura, o arquivo vai para o Google.")).toBeTruthy();
      cleanup();
    }
  });

  it("does not offer it for a file the AI does not take", () => {
    list({ ...material(null), sizeBytes: 15 * 1024 * 1024 }, { ...material(null), mimeType: "text/plain" });
    expect(readButtons()).toEqual([]);
  });

  it("without a provider: off, focusable, and says why", async () => {
    render(<MaterialList termId="t1" materials={[material(null)]} courses={courses} aiConfigured={false} empty="Nada" />);
    const button = screen.getByRole("button", { name: /^Ler plano/ });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    const note = document.getElementById(button.getAttribute("aria-describedby") ?? "");
    expect(note?.textContent).toBe("A leitura por IA ainda não está configurada.");
    await click(/^Ler plano/);
    expect(readMaterial).not.toHaveBeenCalled();
  });

  it("shows the privacy notice when the server asks, and sends again with the answer", async () => {
    const file = material(null, "c1");
    readMaterial.mockResolvedValueOnce({ privacyRequired: true }).mockResolvedValueOnce({});
    list(file);
    await click(/^Ler plano/);
    expect(readMaterial).toHaveBeenLastCalledWith(file.id, "syllabus", false);
    expect(screen.getByRole("heading", { name: "Antes da primeira leitura por IA" })).toBeTruthy();
    await click("Enviar para leitura");
    expect(readMaterial).toHaveBeenLastCalledWith(file.id, "syllabus", true);
  });

  it("shows why the server refused", async () => {
    readMaterial.mockResolvedValue({ message: "Este arquivo já tem uma leitura." });
    list(material(null));
    await click(/^Ler horário/);
    expect(screen.getByRole("alert").textContent).toBe("Este arquivo já tem uma leitura.");
  });
});

describe("the menu of a file", () => {
  const DONE = { errors: {}, done: true };
  const click = (role: string, name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole(role, { name })));
  const open = async (item: string) => {
    await click("button", "Mais opções de horario.png");
    await click("menuitem", item);
  };
  beforeEach(() => {
    vi.useRealTimers();
    for (const action of Object.values(materialActions)) action.mockReset().mockResolvedValue(DONE);
  });

  it("renames, starting from the current name", async () => {
    const file = material(null, "c1");
    list(file);
    await open("Renomear");
    const field = screen.getByLabelText<HTMLInputElement>("Novo nome");
    expect(field.value).toBe("horario.png");
    fireEvent.change(field, { target: { value: "Plano.png" } });
    await click("button", "Salvar");
    expect(materialActions.renameMaterialAction.mock.calls[0][0]).toBe(file.id);
    expect(materialActions.renameMaterialAction.mock.calls[0][2].get("name")).toBe("Plano.png");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves to where the file is not yet", async () => {
    list(material(null, "c1"));
    await open("Mover para outra disciplina");
    await click("button", "Mover arquivo");
    expect(materialActions.moveMaterialAction.mock.calls[0][2].get("place")).toBe("term");
    cleanup();
    list(material(null));
    await open("Mover para outra disciplina");
    await click("button", "Mover arquivo");
    expect(materialActions.moveMaterialAction.mock.calls[1][2].get("place")).toBe("c1");
    cleanup();
    // A file of a term without courses has nowhere to go.
    render(<MaterialList termId="t1" materials={[material(null)]} courses={[]} aiConfigured empty="Nada" />);
    await click("button", "Mais opções de horario.png");
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Renomear", "Apagar arquivo"]);
  });

  it("says that a reading waiting for the review goes with the file", async () => {
    list(material({ status: "awaiting_review", flow: "syllabus", error: null }, "c1"));
    await open("Apagar arquivo");
    expect(screen.getByRole("alertdialog").textContent).toContain("A leitura que espera a sua revisão sai junto");
  });

  it("asks before deleting, and shows why the server refused", async () => {
    const file = { ...material(null, "c1"), use: { assessments: 3, planRule: true } };
    materialActions.deleteMaterialAction.mockResolvedValueOnce({ errors: { form: "A IA está lendo este arquivo agora." } });
    list(file);
    await open("Apagar arquivo");
    const dialog = screen.getByRole("alertdialog");
    expect(dialog.querySelector("h2")?.textContent).toBe('Apagar "horario.png"?');
    expect([...dialog.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "O arquivo sai do app e não dá para desfazer.",
      "As 3 avaliações lidas dele continuam, mas sem o link para o arquivo.",
      "A regra copiada do plano deixa de aparecer.",
    ]);
    expect(materialActions.deleteMaterialAction).not.toHaveBeenCalled();
    await click("button", "Apagar arquivo");
    expect(screen.getByRole("alert").textContent).toBe("A IA está lendo este arquivo agora.");
    await click("button", "Apagar arquivo");
    expect(materialActions.deleteMaterialAction).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

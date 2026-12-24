// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UnsavedGuard } from "@/components/forms/unsaved-guard";
import { UploadDialog, afterUploadHref } from "@/components/materials/upload-dialog";
import { contentSizedGrids } from "../../helpers/narrow-grids";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

const TERM = "t1";
const fetchMock = vi.fn();

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const created = (aiJob: { id: string } | null) =>
  new Response(JSON.stringify({ material: { id: "m1" }, aiJob }), { status: 201 });

async function upload(choice: "Só guardar" | "Ler plano") {
  render(<UploadDialog aiConfigured termId={TERM} courses={[{ id: "c1", name: "Cálculo I" }] as never} defaultCourseId="c1" />);
  fireEvent.click(screen.getByRole("button", { name: /Enviar arquivo/ }));
  const file = new File(["%PDF-1.4"], "plano.pdf", { type: "application/pdf" });
  fireEvent.change(await screen.findByLabelText("Arquivo"), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("radio", { name: choice }));
  const submit = screen.getByRole("button", { name: choice === "Ler plano" ? "Enviar e ler plano" : "Enviar" });
  fireEvent.click(submit);
}

describe("after the upload", () => {
  it("goes to the reading screen when a reading was asked", async () => {
    fetchMock.mockResolvedValue(created({ id: "job-1" }));
    await upload("Ler plano");
    await waitFor(() => expect(push).toHaveBeenCalledWith("/terms/t1/readings/job-1"));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks before leaving a screen with something not saved", async () => {
    fetchMock.mockResolvedValue(created({ id: "job-1" }));
    render(<UnsavedGuard hasChanges={() => true} />);
    await upload("Ler plano");
    expect(await screen.findByRole("alertdialog", { name: "Sair sem salvar?" })).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sair sem salvar" }));
    expect(push).toHaveBeenCalledWith("/terms/t1/readings/job-1");
  });

  it("stays on the page for 'Só guardar'", async () => {
    fetchMock.mockResolvedValue(created(null));
    await upload("Só guardar");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(push).not.toHaveBeenCalled();
  });

  it("reads the job id only from a well-formed answer", () => {
    expect(afterUploadHref("t1", { aiJob: { id: "j" } })).toBe("/terms/t1/readings/j");
    expect(afterUploadHref("t1", { aiJob: null })).toBeNull();
    expect(afterUploadHref("t1", null)).toBeNull();
    expect(afterUploadHref("t1", { aiJob: { id: 3 } })).toBeNull();
  });
});

it("a long course name cannot widen the dialog on a phone", async () => {
  render(<UploadDialog aiConfigured termId={TERM} courses={[{ id: "c1", name: "Algoritmos e Estruturas de Dados Avançadas" }] as never} defaultCourseId="c1" />);
  fireEvent.click(screen.getByRole("button", { name: /Enviar arquivo/ }));
  const dialog = await screen.findByRole("dialog");
  expect(contentSizedGrids(screen.getByRole("combobox"), dialog)).toEqual([]);
  expect(contentSizedGrids(screen.getByLabelText("Arquivo"), dialog)).toEqual([]);
});

it("opens on the reading and with the name its button promises", async () => {
  render(<UploadDialog aiConfigured termId={TERM} courses={[]} label="Enviar print do horário" defaultFlow="schedule" />);
  fireEvent.click(screen.getByRole("button", { name: "Enviar print do horário" }));
  expect(await screen.findByRole("dialog", { name: "Enviar print do horário" })).toBeTruthy();
  expect((screen.getByRole("radio", { name: "Ler horário" }) as HTMLInputElement).checked).toBe(true);
  expect(screen.getByRole("button", { name: "Enviar e ler horário" })).toBeTruthy();
});

describe("without an AI provider", () => {
  it("says so before sending, offers no reading, and only stores the file", async () => {
    fetchMock.mockResolvedValue(created(null));
    render(<UploadDialog aiConfigured={false} termId={TERM} courses={[]} label="Enviar print do horário" defaultFlow="schedule" />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar print do horário" }));
    expect(await screen.findByText("A leitura por IA está desligada")).toBeTruthy();
    expect(screen.getByText("Falta configurar a chave. O README explica como. O arquivo será guardado mesmo assim.")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByText(/vai para o Google/)).toBeNull();

    fireEvent.change(screen.getByLabelText("Arquivo"), { target: { files: [new File(["%PDF-1.4"], "horario.pdf")] } });
    fireEvent.click(screen.getByRole("button", { name: "Só guardar o arquivo" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect((fetchMock.mock.calls[0][1].body as FormData).has("aiFlow")).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});

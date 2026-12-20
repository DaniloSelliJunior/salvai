// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type MaterialWithReading, MaterialList } from "@/components/materials/material-list";
import { READING_REFRESH_MS } from "@/components/materials/reading-auto-refresh";
import type { MaterialReading } from "@/db/ai-jobs";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/actions/readings", () => ({ dismissReadingAction: vi.fn(), retryReadingAction: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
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
    reading: reading && { jobId: `job-${id}`, ...reading },
  };
}

const list = (...materials: MaterialWithReading[]) =>
  render(<MaterialList termId="t1" materials={materials} empty="Nada" />);

describe("MaterialList", () => {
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
    const links = screen.getAllByRole("link", { name: "Cadastrar à mão" }).map((a) => a.getAttribute("href"));
    // A file of the term goes to the list of courses; a course file, to the
    // assessments of its course.
    expect(links).toEqual(["/terms/t1#disciplinas", "/terms/t1/courses/c1#avaliacoes"]);
    // "Tentar de novo" puts it back in the queue; "Dispensar" hides it.
    expect(screen.getAllByRole("button", { name: "Tentar de novo" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Dispensar" })).toHaveLength(2);
  });

  it("links a reading awaiting review to its review screen", () => {
    const awaiting = material({ status: "awaiting_review", flow: "syllabus", error: null }, "c1");
    list(awaiting);
    expect(screen.getByText("A IA leu o plano de ensino. Confira antes de salvar.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Revisar" }).getAttribute("href")).toBe(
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

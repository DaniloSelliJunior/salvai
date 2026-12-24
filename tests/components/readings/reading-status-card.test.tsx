// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { READING_REFRESH_MS } from "@/components/materials/reading-auto-refresh";
import { ReadingFailedCard, ReadingWaitCard } from "@/components/readings/reading-status-card";
import { readingScreen } from "@/domain/ai-reading";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const cancelReading = vi.hoisted(() => vi.fn());
vi.mock("@/actions/readings", () => ({
  cancelReadingAction: cancelReading,
  retryReadingAction: vi.fn(),
  dismissReadingAction: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
  refresh.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const back = { href: "/terms/t1/courses/c1", label: "Voltar para a disciplina" };

describe("reading screen", () => {
  it("in the queue or reading: spinning icon, the file, that it may leave, and refreshes every 3 s", () => {
    render(<ReadingWaitCard jobId="j1" fileName="<b>plano</b>.pdf" wait={{ kind: "reading" }} back={back} />);
    expect(screen.getByRole("heading", { name: "Lendo o arquivo…" })).toBeTruthy();
    expect(screen.getByText("<b>plano</b>.pdf")).toBeTruthy(); // text, never HTML
    expect(screen.getByText("Pode levar um pouco mais de 1 minuto.")).toBeTruthy();
    expect(screen.getByText(/Você pode sair: a leitura continua em segundo plano/)).toBeTruthy();
    expect(document.querySelector(".motion-safe\\:animate-spin")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Voltar para a disciplina" }).getAttribute("href")).toBe("/terms/t1/courses/c1");
    act(() => vi.advanceTimersByTime(READING_REFRESH_MS * 2));
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("waiting: the AI is busy, when it tries again, and that it may leave, once", () => {
    render(
      <ReadingWaitCard
        jobId="j1"
        fileName="horario.png"
        wait={{ kind: "waiting", inMs: 90_000 }}
        back={{ href: "/terms/t1", label: "Voltar para o semestre" }}
      />,
    );
    expect(screen.getByRole("heading", { name: "A IA está ocupada" })).toBeTruthy();
    expect(screen.getByText("Vou tentar de novo em cerca de 2 minutos. Você pode sair desta tela.")).toBeTruthy();
    expect(screen.getAllByText(/Você pode sair/)).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Voltar para o semestre" })).toBeTruthy();
    expect(document.querySelector(".motion-safe\\:animate-spin")).toBeNull();
  });

  it.each([{ kind: "reading" } as const, { kind: "waiting", inMs: 90_000 } as const])(
    "$kind: cancels in one click and goes back to the file",
    async (wait) => {
      cancelReading.mockReset();
      render(<ReadingWaitCard jobId="j1" fileName="plano.pdf" wait={wait} back={back} />);
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancelar leitura" })));
      expect(cancelReading).toHaveBeenCalledTimes(1);
      expect(cancelReading.mock.calls[0].slice(0, 2)).toEqual(["j1", true]);
      expect(screen.queryByRole("alertdialog")).toBeNull();
    },
  );

  it("failed: the fixed message, that nothing was saved, and the three ways out", () => {
    render(
      <ReadingFailedCard
        jobId="j1"
        termId="t1"
        courseId="c1"
        flow="syllabus"
        fileName="plano.pdf"
        message="A chave da IA não foi aceita pelo Google."
      />,
    );
    expect(screen.getByRole("heading", { name: "Não foi possível ler o arquivo" })).toBeTruthy();
    expect(screen.getByText("A chave da IA não foi aceita pelo Google.")).toBeTruthy();
    expect(screen.getByText("Nada foi salvo. O arquivo continua guardado e você pode cadastrar à mão.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cadastrar à mão" }).getAttribute("href")).toBe("/terms/t1/courses/c1/grades");
    expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dispensar" })).toBeTruthy();
    act(() => vi.advanceTimersByTime(READING_REFRESH_MS * 2));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("picks the screen by the state: the review shows by itself as soon as it is ready", () => {
    expect(readingScreen("pending", false)).toBe("wait");
    expect(readingScreen("running", false)).toBe("wait");
    expect(readingScreen("failed", false)).toBe("failed");
    expect(readingScreen("awaiting_review", true)).toBe("review");
    expect(readingScreen("awaiting_review", false)).toBe("unreadable");
    expect(readingScreen("completed", false)).toBe("closed");
    expect(readingScreen("discarded", false)).toBe("closed");
  });
});

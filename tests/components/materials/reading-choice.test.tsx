// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReadingChoice } from "@/components/materials/reading-choice";
import { AI_MAX_FILE_BYTES } from "@/domain/ai-reading";

afterEach(cleanup);

const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;

describe("ReadingChoice", () => {
  it("offers the two readings and says the file goes to Google", () => {
    const onChange = vi.fn();
    render(<ReadingChoice value="none" onChange={onChange} fileSize={1024} />);
    expect(radio("Só guardar").checked).toBe(true);
    expect(screen.getByText("Na leitura, o arquivo vai para o Google.")).toBeTruthy();

    fireEvent.click(radio("Ler horário"));
    expect(onChange).toHaveBeenCalledWith("schedule");
    fireEvent.click(radio("Ler plano"));
    expect(onChange).toHaveBeenCalledWith("syllabus");
  });

  it("disables the readings for a file above 14 MB and says why", () => {
    render(<ReadingChoice value="none" onChange={vi.fn()} fileSize={AI_MAX_FILE_BYTES + 1} />);
    expect(radio("Ler horário").disabled).toBe(true);
    expect(radio("Ler plano").disabled).toBe(true);
    expect(radio("Só guardar").disabled).toBe(false);
    expect(screen.getByText("Grande demais para leitura automática; cadastre à mão.")).toBeTruthy();
  });

  it("keeps the readings for a file of exactly 14 MB, and before a file is chosen", () => {
    const { rerender } = render(<ReadingChoice value="none" onChange={vi.fn()} fileSize={AI_MAX_FILE_BYTES} />);
    expect(radio("Ler plano").disabled).toBe(false);
    rerender(<ReadingChoice value="none" onChange={vi.fn()} fileSize={undefined} />);
    expect(radio("Ler plano").disabled).toBe(false);
  });
});

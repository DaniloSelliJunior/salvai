// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DateField } from "../../../src/components/forms/date-field";

afterEach(cleanup);

// What the form would send: the hidden input named after the field.
const sent = (container: HTMLElement, name = "date") =>
  (container.querySelector(`input[type=hidden][name=${name}]`) as HTMLInputElement).value;

const textbox = () => screen.getByLabelText("Data") as HTMLInputElement;

describe("DateField", () => {
  it("puts the slashes while typing and sends AAAA-MM-DD", () => {
    const { container } = render(<DateField name="date" label="Data" />);
    fireEvent.change(textbox(), { target: { value: "15032027" } });
    expect(textbox().value).toBe("15/03/2027");
    expect(sent(container)).toBe("2027-03-15");
  });

  it("shows an ISO default as dd/mm/aaaa", () => {
    const { container } = render(<DateField name="date" label="Data" defaultValue="2026-09-07" />);
    expect(textbox().value).toBe("07/09/2026");
    expect(sent(container)).toBe("2026-09-07");
  });

  it("keeps the text the server refused, and sends it again as typed", () => {
    const { container } = render(<DateField name="date" label="Data" defaultValue="31/02/2027" />);
    expect(textbox().value).toBe("31/02/2027");
    expect(sent(container)).toBe("31/02/2027");
  });

  it("sends nothing when empty", () => {
    const { container } = render(<DateField name="date" label="Data" />);
    expect(sent(container)).toBe("");
  });

  it("only the hidden input has the name, so the form sends a single value", () => {
    const { container } = render(<DateField name="date" label="Data" />);
    expect(container.querySelectorAll("[name=date]")).toHaveLength(1);
  });

  it("checks on leaving the field and clears the message when typing again", () => {
    render(<DateField name="date" label="Data" min="2026-08-05" max="2026-12-11" />);
    fireEvent.change(textbox(), { target: { value: "25122026" } });
    fireEvent.blur(textbox());
    expect(screen.getByRole("alert").textContent).toContain("dentro do semestre (05/08/2026 a 11/12/2026)");
    expect(textbox().getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(textbox(), { target: { value: "2512202" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the server error over its own check", () => {
    render(<DateField name="date" label="Data" error="Informe uma data de feriado válida." />);
    expect(screen.getByRole("alert").textContent).toContain("Informe uma data de feriado válida.");
  });

  it("fills the text from the calendar picker, limited to the term", () => {
    const { container } = render(<DateField name="date" label="Data" min="2026-08-05" max="2026-12-11" />);
    const native = container.querySelector("input[type=date]") as HTMLInputElement;
    expect(native.min).toBe("2026-08-05");
    expect(native.max).toBe("2026-12-11");
    expect(native.name).toBe("");
    fireEvent.change(native, { target: { value: "2026-10-12" } });
    expect(textbox().value).toBe("12/10/2026");
    expect(sent(container)).toBe("2026-10-12");
  });

  it("can leave out the calendar button", () => {
    const { container } = render(<DateField name="date" label="Data" picker={false} />);
    expect(container.querySelector("input[type=date]")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/form-state";
import { SlotChangeDialog } from "@/components/calendar/slot-change-dialog";
import type { ScheduleSlotInput } from "@/domain/generate-lessons";

afterEach(cleanup);

// 18 Mondays, 08-10 to 12-07.
const term = { startDate: "2026-08-05", endDate: "2026-12-11" };
const slot: ScheduleSlotInput = {
  id: "s1",
  courseId: "c1",
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: "Sala 12",
  validFrom: null,
  validUntil: null,
};

function open(props: { slot?: ScheduleSlotInput; others?: ScheduleSlotInput[]; answer?: FormState } = {}) {
  const sent: Record<string, FormDataEntryValue>[] = [];
  const action = vi.fn(async (_prev: FormState, form: FormData) => {
    sent.push(Object.fromEntries(form));
    return props.answer ?? { errors: {}, done: true };
  });
  render(
    <SlotChangeDialog action={action} term={term} slot={props.slot ?? slot} others={props.others ?? []} holidays={["2026-09-07"]} />,
  );
  fireEvent.click(screen.getByRole("button", { name: /^Trocar a partir de…/ }));
  return { action, sent };
}

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const box = () => screen.getByRole("region", { name: "O que vai acontecer" });
const submit = () => screen.getByRole("button", { name: "Trocar horário" });
const isBlocked = () => submit().getAttribute("aria-disabled") === "true";

describe("SlotChangeDialog", () => {
  it("starts with the current class, no date, and the button blocked with the reason", () => {
    const { action } = open();
    expect(screen.getByRole("heading", { name: "Trocar o horário a partir de uma data" })).toBeTruthy();
    expect(screen.getByText(/segunda, 08:00–10:00.*As aulas até a véspera da troca ficam como estão\./)).toBeTruthy();
    expect((screen.getByLabelText("Local (opcional)") as HTMLInputElement).value).toBe("Sala 12");
    expect((screen.getByLabelText("Início") as HTMLInputElement).value).toBe("08:00");
    expect(box().textContent).toContain("Informe a data da troca");
    expect(isBlocked()).toBe(true);
    const reason = document.getElementById(submit().getAttribute("aria-describedby")!);
    expect(reason?.textContent).toContain("resolva o que a caixa acima diz");
    fireEvent.click(submit());
    expect(action).not.toHaveBeenCalled();
  });

  it("shows both sides with the number of lessons as the fields change", () => {
    open();
    type("Vale o novo horário a partir de", "05102026");
    expect(box().textContent).toContain("Nada mudou");
    expect(isBlocked()).toBe(true);

    type("Início", "14:00");
    type("Fim", "16:00");
    // 8 Mondays until 04/10, minus the holiday.
    expect(box().textContent).toContain("Até 04/10: segunda, 08:00–10:00 · 7 aulas, não mudam.");
    expect(box().textContent).toContain(
      "De 05/10 em diante: segunda, 14:00–16:00 · 10 aulas novas (as antigas depois dessa data saem).",
    );
    expect(isBlocked()).toBe(false);
    expect(submit().getAttribute("aria-describedby")).toBeNull();
  });

  it("says why in the box for a bad time, the first day or a conflict", () => {
    open({ others: [{ ...slot, id: "s2", startTime: "15:00", endTime: "17:00" }] });
    type("Vale o novo horário a partir de", "05102026");
    type("Início", "11:00");
    expect(box().textContent).toContain("terminar depois de começar");
    type("Fim", "");
    expect(box().textContent).toContain("hora de fim");
    type("Fim", "16:00");
    expect(box().textContent).toContain("Conflita com um horário já cadastrado nesta disciplina: segunda, 15:00–17:00");
    type("Fim", "12:00");
    expect(isBlocked()).toBe(false);
    type("Vale o novo horário a partir de", "05082026");
    expect(box().textContent).toContain("Use Editar");
    type("Vale o novo horário a partir de", "31022026");
    expect(box().textContent).toContain("Informe a data da troca");
    expect(isBlocked()).toBe(true);
  });

  it("shows the inherited end when the class has one", () => {
    open({ slot: { ...slot, validUntil: "2026-10-31" } });
    type("Vale o novo horário a partir de", "05102026");
    type("Local (opcional)", "Lab 3");
    expect(box().textContent).toContain("De 05/10 até 31/10: segunda, 08:00–10:00 · 4 aulas novas");
  });

  it("sends the date in ISO with the day, the hours and the place, and closes", async () => {
    const { sent } = open();
    type("Vale o novo horário a partir de", "05102026");
    fireEvent.click(screen.getByRole("combobox", { name: "Dia da semana" }));
    const option = within(screen.getByRole("listbox")).getByRole("option", { name: "Quarta" });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    type("Local (opcional)", "Lab 3");
    expect(box().textContent).toContain("De 05/10 em diante: quarta, 08:00–10:00 · 10 aulas novas");
    await act(async () => fireEvent.click(submit()));
    expect(sent).toEqual([
      { validFrom: "2026-10-05", weekday: "3", location: "Lab 3", startTime: "08:00", endTime: "10:00" },
    ]);
    expect(screen.queryByRole("heading", { name: "Trocar o horário a partir de uma data" })).toBeNull();
  });

  it("keeps what was typed and shows the server's message on its field", async () => {
    open({ answer: { errors: { validFrom: "Este horário vale só até 30/09/2026." } } });
    type("Vale o novo horário a partir de", "05102026");
    type("Local (opcional)", "Lab 3");
    await act(async () => fireEvent.click(submit()));
    expect(screen.getByRole("alert").textContent).toContain("Este horário vale só até 30/09/2026.");
    expect((screen.getByLabelText("Vale o novo horário a partir de") as HTMLInputElement).value).toBe("05/10/2026");
    expect((screen.getByLabelText("Local (opcional)") as HTMLInputElement).value).toBe("Lab 3");
    expect(isBlocked()).toBe(false);
  });

  it("starts over on each opening", () => {
    open();
    type("Vale o novo horário a partir de", "05102026");
    type("Local (opcional)", "Lab 3");
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    fireEvent.click(screen.getByRole("button", { name: /^Trocar a partir de…/ }));
    expect((screen.getByLabelText("Local (opcional)") as HTMLInputElement).value).toBe("Sala 12");
    expect(box().textContent).toContain("Informe a data da troca");
  });
});

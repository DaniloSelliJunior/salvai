// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/form-state";
import { HolidayDialog } from "@/components/calendar/holiday-dialog";
import { NationalHolidaysDialog } from "@/components/calendar/national-holidays-dialog";
import { SlotChangeDialog } from "@/components/calendar/slot-change-dialog";
import { SlotDialog } from "@/components/calendar/slot-dialog";
import { DeleteButton } from "@/components/forms/delete-button";
import type { Action } from "@/components/forms/field";

afterEach(cleanup);

const term = { startDate: "2026-08-05", endDate: "2026-12-11" };
const slot = {
  id: "s1",
  courseId: "c1",
  weekday: 1,
  startTime: "08:00",
  endTime: "10:00",
  location: "Sala 12",
  validFrom: null,
  validUntil: null,
};
const holiday = { title: "Recesso", date: "2026-08-10" };
const national = [
  { date: "2026-09-07", title: "Independência", optional: false, exists: false },
  { date: "2026-10-12", title: "Nossa Senhora Aparecida", optional: false, exists: false },
];

const DONE: FormState = { errors: {}, done: true };
const sentence = "Esta mudança apagaria as marcas de presença de 2 aulas. Nada foi alterado.";
const ASKS: FormState = { errors: { form: sentence }, needsConfirmation: true, lostMarks: 2 };

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const question = () => screen.queryByRole("heading", { name: "Apagar registros de aulas?" });

// Every dialog whose form may erase marks: how it opens, what is typed and
// the button that sends it.
const dialogs: { name: string; trigger: string; submit: string; fill?: () => void; element: (action: Action) => React.ReactNode }[] = [
  {
    name: "trocar horário",
    trigger: "Trocar a partir de… (segunda, 08:00–10:00)",
    submit: "Trocar horário",
    fill: () => {
      type("Vale o novo horário a partir de", "05102026");
      type("Local (opcional)", "Lab 3");
    },
    element: (action) => <SlotChangeDialog action={action} term={term} slot={slot} others={[]} holidays={[]} />,
  },
  {
    name: "editar horário",
    trigger: "Editar horário de segunda, 08:00–10:00",
    submit: "Salvar alterações",
    element: (action) => <SlotDialog action={action} term={term} slot={slot} />,
  },
  {
    name: "criar feriado",
    trigger: "Adicionar feriado",
    submit: "Salvar feriado",
    fill: () => {
      type("Nome", "Independência");
      type("Data", "07092026");
    },
    element: (action) => <HolidayDialog action={action} term={term} />,
  },
  {
    name: "editar feriado",
    trigger: "Editar Recesso, 10/08",
    submit: "Salvar alterações",
    element: (action) => <HolidayDialog action={action} term={term} holiday={holiday} />,
  },
  {
    name: "feriados nacionais",
    trigger: "Adicionar feriados nacionais",
    submit: "Adicionar marcados",
    element: (action) => <NationalHolidaysDialog action={action} holidays={national} />,
  },
];

describe.each(dialogs)("$name", ({ trigger, submit, fill, element }) => {
  async function send(...answers: FormState[]) {
    const sent: [string, FormDataEntryValue][][] = [];
    const action = vi.fn(async (_prev: FormState, form: FormData) => {
      sent.push([...form.entries()]);
      return answers[sent.length - 1];
    });
    render(element(action));
    await click(trigger);
    fill?.();
    await click(submit);
    return sent;
  }

  it("without marks to lose, sends once and closes", async () => {
    const sent = await send(DONE);
    expect(sent).toHaveLength(1);
    expect(question()).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks in the same dialog and sends the same form again with the confirmation", async () => {
    const sent = await send(ASKS, DONE);
    expect(question()).toBeTruthy();
    expect(screen.getByRole("dialog").textContent).toContain(sentence);
    expect(screen.queryByRole("button", { name: submit })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancelar" }));

    await click("Apagar e continuar");
    expect(sent[1]).toEqual([...sent[0], ["confirmLostMarks", "true"]]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Cancelar closes and sends nothing else; opening again starts at the form", async () => {
    const sent = await send(ASKS);
    await click("Cancelar");
    expect(sent).toHaveLength(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    await click(trigger);
    expect(question()).toBeNull();
    expect(screen.getByRole("button", { name: submit })).toBeTruthy();
  });
});

it("the national holidays go back with every checked date", async () => {
  const sent: FormDataEntryValue[][] = [];
  const action = async (_prev: FormState, form: FormData) => {
    sent.push(form.getAll("date"));
    return sent.length === 1 ? ASKS : DONE;
  };
  render(<NationalHolidaysDialog action={action} holidays={national} />);
  await click("Adicionar feriados nacionais");
  await click("Adicionar marcados");
  await click("Apagar e continuar");
  expect(sent).toEqual([["2026-09-07", "2026-10-12"], ["2026-09-07", "2026-10-12"]]);
});

it("an error after confirming goes back to the form with the message and what was typed", async () => {
  const answers: FormState[] = [ASKS, { errors: { title: "Informe o nome." } }];
  render(<HolidayDialog action={async () => answers.shift()!} term={term} />);
  await click("Adicionar feriado");
  type("Nome", "Independência");
  type("Data", "07092026");
  await click("Salvar feriado");
  await click("Apagar e continuar");
  expect(question()).toBeNull();
  expect(screen.getByRole("alert").textContent).toContain("Informe o nome.");
  expect((screen.getByLabelText("Nome") as HTMLInputElement).value).toBe("Independência");
});

describe("remover horário", () => {
  const open = async (...answers: FormState[]) => {
    const action = vi.fn(async (confirmLostMarks: boolean) => (confirmLostMarks ? answers[1] : answers[0]));
    render(<DeleteButton action={action} what="horário" description="Sai o horário de segunda." />);
    await click("Remover horário");
    expect(screen.getByText("Sai o horário de segunda.")).toBeTruthy();
    await click("Remover");
    return action;
  };

  it("without marks to lose, removes and closes", async () => {
    const action = await open(DONE);
    expect(action.mock.calls).toEqual([[false]]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("asks in the same dialog before erasing marks", async () => {
    const action = await open(ASKS, DONE);
    expect(question()).toBeTruthy();
    expect(screen.getByRole("alertdialog").textContent).toContain(sentence);
    await click("Apagar e continuar");
    expect(action.mock.calls).toEqual([[false], [true]]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("Cancelar removes nothing", async () => {
    const action = await open(ASKS);
    await click("Cancelar");
    expect(action).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

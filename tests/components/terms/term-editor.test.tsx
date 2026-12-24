// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TermEditor } from "@/components/terms/term-editor";
import { TermForm } from "@/components/terms/term-form";

const actions = vi.hoisted(() => ({ updateTermAction: vi.fn(), deleteTermAction: vi.fn() }));
vi.mock("@/actions/terms", () => actions);
const DONE = { errors: {}, done: true };

const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const editor = (empty: boolean) =>
  render(
    <TermEditor
      term={{ id: "t1", name: "2026/2", startDate: "2026-08-03", endDate: "2026-12-18" }}
      contents={{ empty, holidays: 1 }}
      today="2026-12-01"
    />,
  );

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset().mockResolvedValue(DONE);
});
afterEach(cleanup);

it("asks before saving dates that take lessons, and sends the same form again", async () => {
  actions.updateTermAction.mockResolvedValueOnce({
    errors: { form: "5 aulas deixam de existir. Nada foi alterado ainda." },
    needsConfirmation: true,
    lostMarks: 0,
    question: { title: "Mudar as datas do semestre?", confirm: "Salvar mesmo assim" },
  });
  editor(false);
  await click("Editar semestre");
  expect(screen.queryByRole("button", { name: "Apagar semestre" })).toBeNull();
  type("Fim", "20/11/2026");
  await click("Salvar");
  const dialog = screen.getByRole("dialog");
  expect(dialog.querySelector("h2")?.textContent).toBe("Mudar as datas do semestre?");
  expect(dialog.textContent).toContain("5 aulas deixam de existir.");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancelar" }));
  await click("Salvar mesmo assim");
  const sent = actions.updateTermAction.mock.calls.map(([id, , form]) => [id, form.get("endDate"), form.get("confirmLostMarks")]);
  expect(sent).toEqual([
    ["t1", "2026-11-20", null],
    ["t1", "2026-11-20", "true"],
  ]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("marks to lose: the question every change already uses", async () => {
  actions.updateTermAction.mockResolvedValueOnce({ errors: { form: "x" }, needsConfirmation: true, lostMarks: 2 });
  editor(false);
  await click("Editar semestre");
  await click("Salvar");
  expect(screen.getByRole("dialog").querySelector("h2")?.textContent).toBe("Apagar registros de aulas?");
  expect(screen.getByRole("button", { name: "Apagar e continuar" })).toBeTruthy();
});

it("an empty term can be deleted, after a question", async () => {
  editor(true);
  await click("Editar semestre");
  await click("Apagar semestre");
  expect(screen.getByRole("alertdialog").textContent).toContain("O feriado cadastrado nele sai junto.");
  await click("Apagar semestre");
  expect(actions.deleteTermAction).toHaveBeenCalledExactlyOnceWith("t1");
});

it("the notice follows the dates, when creating too, and does not block", async () => {
  const create = vi.fn().mockResolvedValue({ errors: {} });
  render(<TermForm action={create} today="2026-12-01" />);
  const notice = () => screen.queryByText(/Confira as datas/)?.textContent;
  type("Nome", "2027/1");
  type("Início", "01/02/2027");
  expect(notice()).toBeUndefined();
  type("Fim", "01/03/2027");
  expect(notice()).toBe("Este semestre tem menos de 2 meses. Confira as datas.");
  await click("Criar semestre");
  expect(create.mock.calls[0][1].get("endDate")).toBe("2027-03-01");
  type("Fim", "01/07/2027");
  expect(notice()).toBeUndefined();
});

// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/form-state";
import { AttendanceCard } from "@/components/grades/attendance-card";
import { type CourseLesson, attendanceSummary } from "@/domain/attendance";
import { buildAttendanceView } from "@/domain/attendance-view";

const setMark = vi.fn<(...args: unknown[]) => Promise<FormState>>();
const markAll = vi.fn<(...args: unknown[]) => Promise<FormState>>();
const setHours = vi.fn<(...args: unknown[]) => Promise<FormState>>();
vi.mock("@/actions/attendance", () => ({
  setLessonMarkAction: (...args: unknown[]) => setMark(...args),
  markLessonsAttendedAction: (...args: unknown[]) => markAll(...args),
  setLessonHoursAction: (...args: unknown[]) => setHours(...args),
}));
const saveSettings = vi.fn<(courseId: string, prev: FormState, form: FormData) => Promise<FormState>>();
vi.mock("@/actions/grades", () => ({
  saveAttendanceSettingsAction: (courseId: string, prev: FormState, form: FormData) => saveSettings(courseId, prev, form),
}));

const DONE = { errors: {}, done: true };
beforeEach(() => {
  setMark.mockReset().mockResolvedValue(DONE);
  markAll.mockReset().mockResolvedValue(DONE);
  setHours.mockReset().mockResolvedValue(DONE);
  saveSettings.mockReset().mockResolvedValue(DONE);
});
afterEach(cleanup);

const TODAY = "2026-11-12"; // a Thursday
type Values = Partial<Pick<CourseLesson, "mark" | "hoursOverride" | "startTime">> & { absenceHours?: number };
const lesson = (date: string, values: Values = {}) =>
  ({ id: `${date}${values.startTime ?? ""}`, date, startTime: "08:00", endTime: "12:00", hours: 4, mark: null, ...values }) as CourseLesson;

type Settings = { workloadHours?: number | null; minimumAttendance?: number | null };
function viewOf(lessons: CourseLesson[], { workloadHours = 60, minimumAttendance = 0.75 }: Settings = {}) {
  const settings = { workloadHours, minimumAttendance, lessons, today: TODAY };
  return buildAttendanceView({ ...settings, summary: attendanceSummary(settings) });
}
const page = (lessons: CourseLesson[], settings: Settings = {}) => (
  <AttendanceCard
    view={viewOf(lessons, settings)}
    courseId="c"
    courseHref="/terms/t/courses/c"
    settings={{ workloadHours: 60, minimumAttendance: 0.75, ...settings }}
  />
);
const show = (lessons: CourseLesson[], settings?: Settings) => render(page(lessons, settings));

const absences = (count: number) =>
  Array.from({ length: count }, (_, i) => lesson(`2026-10-0${i + 1}`, { mark: "absent" }));
const card = () => screen.getByRole("region", { name: "Presença" });
const button = (name: string) => screen.getByRole("button", { name });
const click = (name: string) => act(async () => void fireEvent.click(button(name)));

describe("situation", () => {
  it.each([
    [1, "Dentro do limite", "Você faltou 4 h de 15 h permitidas. Ainda pode faltar 11 h (cerca de 2 aulas de 4 h)."],
    [2, "Dentro do limite", "Ainda pode faltar 7 h (cerca de 1 aula de 4 h)."],
    [3, "No limite", "Você faltou 12 h de 15 h permitidas. Ainda pode faltar 3 h (menos que uma aula de 4 h)."],
    [4, "Estourou o limite", "Você faltou 16 h de 15 h permitidas. Passou 1 h do limite."],
  ])("%d absences: %s", (count, label, sentence) => {
    show(absences(count));
    expect(within(card()).getByText(label)).toBeTruthy();
    expect(card().textContent).toContain(sentence);
  });

  it("exactly at the limit: no more absences", () => {
    expect(viewOf(absences(3), { workloadHours: 48 }).usage).toMatchObject({
      situation: "at_limit",
      usedPercent: 100,
      sentence: "Você faltou 12 h de 12 h permitidas. Não pode faltar mais.",
    });
  });

  it("explains the calculation, without saying who made it", () => {
    show(absences(1));
    expect(within(card()).getByText("Ver conta")).toBeTruthy();
    expect(viewOf(absences(1)).usage!.calculation).toEqual([
      "Carga horária: 60 h",
      "Presença mínima: 75%",
      "Horas permitidas de falta: (100% − 75%) × 60 h = 15 h",
      "Horas faltadas: 4 h",
      "Aula usada para converter em aulas: 4 h, a duração mais comum na disciplina",
      "Aulas inteiras que cabem no limite: 15 h ÷ 4 h = 3, sem contar a sobra",
    ]);
    expect(card().textContent).not.toMatch(/\bIA\b/);
  });

  it("zero hours allowed does not break the bar", () => {
    const all = { minimumAttendance: 1 };
    expect(viewOf([lesson("2026-10-01")], all).usage).toMatchObject({ situation: "at_limit", usedPercent: 0 });
    expect(viewOf(absences(1), all).usage).toMatchObject({ situation: "exceeded", usedPercent: 100 });
  });

  it.each([
    [{ workloadHours: null }, "Falta a carga horária da disciplina."],
    [{ minimumAttendance: null }, "Falta a presença mínima."],
    [{ workloadHours: null, minimumAttendance: null }, "Falta a carga horária da disciplina. Falta a presença mínima."],
  ])("something missing: %o", (settings, text) => {
    show([lesson(TODAY)], settings);
    expect(within(card()).getByText(text)).toBeTruthy();
    expect(screen.queryByText("Ver conta")).toBeNull();
    // The lessons can still be marked.
    expect(button("Faltei, 12/11, quinta")).toBeTruthy();
  });
});

describe("lessons", () => {
  it("lists them from the latest, and warns about the ones without a mark only until today", () => {
    show([lesson("2026-11-05", { mark: "attended" }), lesson("2026-11-10"), lesson(TODAY), lesson("2026-11-17"), lesson("2026-11-19")]);
    const past = within(screen.getByRole("list", { name: "Aulas até hoje" })).getAllByRole("listitem");
    expect(past.map((item) => item.querySelector("p")!.textContent)).toEqual([
      "12/11, quintaFalta marcar",
      "10/11, terçaFalta marcar",
      "05/11, quinta",
    ]);
    // "Falta marcar" is not an error, nor something to check.
    expect(within(card()).getAllByText("Falta marcar")[0].className).not.toMatch(/highlight|risk/);
    // Today's lesson may still be to come: it has only its own buttons.
    expect(card().textContent).toContain("1 aula sem marca");
  });

  it("marks the ones without a mark as Fui in one click, and says so where the button was", async () => {
    const none = [lesson("2026-11-05"), lesson("2026-11-10")];
    const others = [
      lesson("2026-10-20", { mark: "absent" }),
      lesson("2026-10-22", { mark: "no_class" }),
      lesson(TODAY),
      lesson("2026-11-17"),
    ];
    const { rerender } = show([...none, ...others]);
    expect(within(card()).getByText("2 aulas sem marca")).toBeTruthy();
    expect(within(card()).getByText("Falta marcar · depois você corrige as exceções")).toBeTruthy();
    button("Marcar as 2 como Fui").focus();
    await click("Marcar as 2 como Fui");
    expect(markAll).toHaveBeenCalledExactlyOnceWith("c", none.map(({ id }) => id));

    rerender(page([...none.map((one) => ({ ...one, mark: "attended" as const })), ...others]));
    const notice = within(card()).getByText("2 aulas marcadas como Fui. Corrija as exceções na lista.");
    expect(document.activeElement).toBe(notice);
    expect(screen.queryByRole("button", { name: /como Fui/ })).toBeNull();
    expect(button("Fui, 10/11, terça").getAttribute("aria-pressed")).toBe("true");
    await click("Faltei, 10/11, terça"); // still editable
    expect(setMark).toHaveBeenCalledWith("2026-11-10", "absent");
  });

  it("a refused batch says why and keeps the button", async () => {
    markAll.mockResolvedValue({ errors: { form: "Não encontrado. Recarregue a página." } });
    show([lesson("2026-11-10")]);
    await click("Marcar como Fui");
    expect(within(card()).getByText("Não encontrado. Recarregue a página.")).toBeTruthy();
    expect(button("Marcar como Fui")).toBeTruthy();
  });

  it("future lessons are collapsed, without marks and without the warning", () => {
    show([lesson("2026-11-19"), lesson("2026-11-17")]);
    const details = screen.getByText("Próximas aulas (2)").closest("details")!;
    expect(details.open).toBe(false);
    expect([...details.querySelectorAll("li")].map((item) => item.querySelector("p")!.textContent)).toEqual([
      "17/11, terça",
      "19/11, quinta",
    ]);
    expect(details.querySelector("[aria-pressed]")).toBeNull();
    expect(card().textContent).not.toContain("Falta marcar");
    expect(card().textContent).not.toContain("sem marca");
    expect(card().textContent).toContain("Nenhuma aula até hoje.");
  });

  it("two lessons on the same day are told apart by the time", () => {
    show([lesson(TODAY), lesson(TODAY, { startTime: "14:00" })]);
    expect(button("Faltei, 12/11, quinta, 08:00")).toBeTruthy();
    expect(button("Faltei, 12/11, quinta, 14:00")).toBeTruthy();
  });

  it("without lessons points to the schedule", () => {
    show([]);
    expect(screen.getByRole("link", { name: "Ir para o horário" }).getAttribute("href")).toBe("/terms/t/courses/c#horario");
  });
});

describe("marks", () => {
  it("saves on the click, and clicking the current mark clears it", async () => {
    show([lesson(TODAY, { mark: "attended" })]);
    expect(button("Fui, 12/11, quinta").getAttribute("aria-pressed")).toBe("true");
    await click("Faltei, 12/11, quinta");
    await click("Não teve aula, 12/11, quinta");
    await click("Fui, 12/11, quinta");
    expect(setMark.mock.calls).toEqual([
      [TODAY, "absent"],
      [TODAY, "no_class"],
      [TODAY, null],
    ]);
  });

  it("shows the problem in the row when the server refuses", async () => {
    setMark.mockResolvedValueOnce({ errors: { form: "Esta aula ainda não aconteceu." } });
    show([lesson(TODAY)]);
    await click("Faltei, 12/11, quinta");
    expect(screen.getByRole("alert").textContent).toBe("Esta aula ainda não aconteceu.");
    expect(button("Faltei, 12/11, quinta").getAttribute("aria-pressed")).toBe("false");
    setMark.mockRejectedValueOnce(new Error("offline"));
    await click("Faltei, 12/11, quinta");
    expect(screen.getByRole("alert").textContent).toContain("Tente de novo");
  });

  it("'Faltei parte' asks for the hours first", async () => {
    show([lesson(TODAY)]);
    await click("Faltei parte, 12/11, quinta");
    expect(setMark).not.toHaveBeenCalled();
    const field = screen.getByRole("textbox", { name: "Quantas horas você faltou em 12/11?" });
    expect(document.activeElement).toBe(field);
    for (const [text, message] of [
      ["", "Informe as horas em número inteiro, a partir de 1."],
      ["1,5", "Informe as horas em número inteiro, a partir de 1."],
      ["5", "Esta aula tem 4 h. Informe de 1 a 4."],
    ]) {
      fireEvent.change(field, { target: { value: text } });
      await click("Salvar");
      expect(screen.getByRole("alert").textContent).toBe(message);
    }
    fireEvent.change(field, { target: { value: "2" } });
    await click("Salvar");
    expect(setMark.mock.calls).toEqual([[TODAY, "partial", 2]]);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(document.activeElement).toBe(button("Faltei parte, 12/11, quinta"));
  });

  it("a partial absence shows its hours, can be changed, and Escape gives up", async () => {
    show([lesson(TODAY, { mark: "partial", absenceHours: 2 })]);
    expect(card().textContent).toContain("Faltou 2 h de 4 h.");
    await click("Mudar as horas que faltou em 12/11, quinta");
    const field = screen.getByRole("textbox") as HTMLInputElement;
    expect(field.value).toBe("2");
    fireEvent.keyDown(field, { key: "Escape" });
    expect(screen.queryByRole("textbox")).toBeNull();
    await click("Faltei parte, 12/11, quinta");
    expect(setMark.mock.calls).toEqual([[TODAY, null]]);
  });
});

describe("hours of a lesson", () => {
  const save = async (text: string) => {
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
    await click("Salvar");
  };

  it("edits them, with the schedule as the hint; empty or equal goes back to it", async () => {
    show([lesson(TODAY)]);
    for (const [text, sent] of [["3", 3], ["", null], ["4", null]] as const) {
      await click("Editar horas da aula de 12/11, quinta");
      expect(card().textContent).toContain("No horário, a aula tem 4 h.");
      await save(text);
      expect(setHours).toHaveBeenLastCalledWith(TODAY, sent);
    }
    expect(screen.queryByText(/^Voltar para/)).toBeNull();
  });

  it("a corrected lesson says so and can go back to the schedule", async () => {
    show([lesson(TODAY, { hoursOverride: 3 })]);
    expect(card().textContent).toContain("3 h (no horário: 4 h)");
    await click("Editar horas da aula de 12/11, quinta");
    await click("Voltar para 4 h");
    expect(setHours).toHaveBeenLastCalledWith(TODAY, null);
  });

  it("keeps the form open with the reason when the server refuses", async () => {
    setHours.mockResolvedValueOnce({ errors: { hours: "Você marcou 3 h de falta nesta aula." } });
    show([lesson(TODAY)]);
    await click("Editar horas da aula de 12/11, quinta");
    await save("2");
    expect(screen.getByRole("alert").textContent).toBe("Você marcou 3 h de falta nesta aula.");
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("2");
  });
});

describe("workload and minimum attendance", () => {
  const EDIT = "Editar carga horária e presença mínima";
  const workload = () => screen.getByRole("textbox", { name: "Carga horária (horas)" }) as HTMLInputElement;
  const minimum = () => screen.getByRole("textbox", { name: "Presença mínima (%)" }) as HTMLInputElement;
  const sent = () => saveSettings.mock.calls.map(([id, , form]) => [id, form.get("workloadHours"), form.get("minimumAttendance")]);

  it("opens with the current values, in percent, and closes after saving", async () => {
    show([]);
    expect(screen.queryByRole("textbox")).toBeNull();
    await click(EDIT);
    expect([workload().value, minimum().value]).toEqual(["60", "75"]);
    expect(document.activeElement).toBe(workload());
    fireEvent.change(minimum(), { target: { value: "80" } });
    await click("Salvar");
    expect(sent()).toEqual([["c", "60", "80"]]);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(document.activeElement).toBe(button(EDIT));
  });

  it("shows each problem next to its field, keeping what was typed", async () => {
    saveSettings.mockResolvedValueOnce({ errors: { minimumAttendance: "Informe a presença mínima em %." } });
    show([]);
    await click(EDIT);
    fireEvent.change(minimum(), { target: { value: "750" } });
    await click("Salvar");
    expect(minimum().value).toBe("750");
    expect(minimum().getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById(minimum().getAttribute("aria-describedby")!)!.textContent).toContain("presença mínima em %");
    expect(workload().getAttribute("aria-invalid")).toBeNull();
    await click("Cancelar");
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("is already open, without 'Cancelar', while something is missing", async () => {
    const missing = { workloadHours: null, minimumAttendance: null };
    const { rerender } = show([lesson(TODAY)], missing);
    expect([workload().value, minimum().value]).toEqual(["", ""]);
    expect(document.activeElement).toBe(document.body);
    expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull();
    // Only one filled in: the form stays, with it.
    fireEvent.change(workload(), { target: { value: "60" } });
    await click("Salvar");
    rerender(page([lesson(TODAY)], { minimumAttendance: null }));
    expect(card().textContent).toContain("Falta a presença mínima.");
    expect(workload().value).toBe("60");
    rerender(page([lesson(TODAY)]));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(card().textContent).toContain("Dentro do limite");
  });
});

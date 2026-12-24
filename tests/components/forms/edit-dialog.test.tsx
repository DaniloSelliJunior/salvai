// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CourseEditor } from "@/components/courses/course-editor";

const actions = vi.hoisted(() => ({ updateCourseAction: vi.fn(), deleteCourseAction: vi.fn() }));
vi.mock("@/actions/courses", () => actions);

const click = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const focused = (name: string) =>
  vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name })));

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset().mockResolvedValue({ errors: {}, done: true });
  render(
    <CourseEditor
      course={{ id: "c1", name: "Cálculo", professor: null }}
      contents={{ assessments: 2, graded: 1, slots: 0, lessons: 0, typed: 0, withCorrectedHours: 0, rule: false, workload: false, minimumAttendance: false, files: 1 }}
    />,
  );
});
afterEach(cleanup);

it("edits the name and the professor", async () => {
  await click("Editar disciplina");
  fireEvent.change(screen.getByLabelText("Professor (opcional)"), { target: { value: "Ana" } });
  await click("Salvar");
  const [id, , form] = actions.updateCourseAction.mock.calls[0];
  expect([id, form.get("name"), form.get("professor")]).toEqual(["c1", "Cálculo", "Ana"]);
  expect(screen.queryByRole("dialog")).toBeNull();
  await focused("Editar disciplina");
});

it("deleting asks first, says what goes, and the question keeps the focus", async () => {
  await click("Editar disciplina");
  await click("Apagar disciplina");
  expect(actions.deleteCourseAction).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
  const question = screen.getByRole("alertdialog");
  expect(question.textContent).toContain('Apagar "Cálculo"?');
  expect(question.textContent).toContain("Saem: 2 avaliações (1 com nota).");
  await focused("Manter");
  await click("Manter");
  expect(actions.deleteCourseAction).not.toHaveBeenCalled();
  await focused("Editar disciplina");

  await click("Editar disciplina");
  await click("Apagar disciplina"); // in the form
  await click("Apagar disciplina"); // in the question
  expect(actions.deleteCourseAction).toHaveBeenCalledExactlyOnceWith("c1");
});

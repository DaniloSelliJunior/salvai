import { describe, expect, it } from "vitest";
import { courseDataState, reviewMinimumAttendance, reviewProfessor } from "@/domain/reading-course";
import { buildSyllabusDraft } from "@/domain/syllabus-draft";

const term = { startDate: "2027-02-01", endDate: "2027-06-30" };
const state = (professor: string | null, absences: string | null) =>
  courseDataState(
    buildSyllabusDraft(
      { courseName: null, professor, workloadText: null, workloadPage: null, assessments: [], gradingRule: null, absenceLimit: absences ? { text: absences, page: 3 } : null, rule: null, contradictions: [] },
      { term, courses: [], materialCourseId: null },
    ),
  );

describe("courseDataState", () => {
  it("fills the fields from the texts copied from the plan", () => {
    expect(state("Ana Exemplo", "Frequência mínima de 75%.")).toEqual({
      professor: { value: "Ana Exemplo", resolution: null, source: { type: "copied", text: "Ana Exemplo", page: null } },
      minimumAttendance: { value: "75", resolution: null, source: { type: "copied", text: "Frequência mínima de 75%.", page: 3 } },
    });
  });

  it("says when the number is a sum of the app", () => {
    expect(state(null, "Até 12,5% de faltas.").minimumAttendance).toMatchObject({ value: "87,5", source: { type: "computed", absences: "12,5" } });
  });

  it("stays empty without a clear number, with the text in view, or without anything", () => {
    expect(state(null, "No máximo 15 horas de falta.").minimumAttendance).toMatchObject({ value: "", source: { type: "unread" } });
    expect(state(null, null)).toMatchObject({
      professor: { value: "", source: { type: "absent" } },
      minimumAttendance: { value: "", source: { type: "absent" } },
    });
  });
});

describe("the fields against the course", () => {
  const field = (value: string, resolution: "keep" | "plan" | null = null) => ({ value, resolution });

  it("fills only what is empty, and never erases", () => {
    expect(reviewProfessor(field("Ana"), null)).toMatchObject({ toSave: "Ana", conflict: false, pending: false });
    expect(reviewProfessor(field(""), "Ana")).toMatchObject({ toSave: null, pending: false });
    expect(reviewMinimumAttendance(field("75"), null).toSave).toBe(0.75);
  });

  it("an equal value is nothing to do", () => {
    expect(reviewProfessor(field("ána  LIMA"), "Ana Lima")).toMatchObject({ toSave: null, conflict: false });
    expect(reviewMinimumAttendance(field("75,00"), 0.75)).toMatchObject({ toSave: null, conflict: false });
  });

  it("a different one waits for the choice", () => {
    expect(reviewMinimumAttendance(field("75"), 0.7)).toMatchObject({ toSave: null, conflict: true, pending: true });
    expect(reviewMinimumAttendance(field("75", "keep"), 0.7)).toMatchObject({ toSave: null, pending: false });
    expect(reviewMinimumAttendance(field("75", "plan"), 0.7)).toMatchObject({ toSave: 0.75, pending: false });
  });
});

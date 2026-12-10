import { describe, expect, it } from "vitest";
import { courseSchema, fieldErrors, termSchema } from "../../src/domain/schemas";

const errorsOf = (result: { success: boolean; error?: unknown }) =>
  result.success ? {} : fieldErrors(result.error as never);

describe("termSchema", () => {
  it("accepts a valid term and trims the name", () => {
    expect(
      termSchema.parse({ name: "  2027/1 ", startDate: "2027-02-01", endDate: "2027-07-01" }),
    ).toEqual({ name: "2027/1", startDate: "2027-02-01", endDate: "2027-07-01" });
  });

  it("requires a name", () => {
    const result = termSchema.safeParse({ name: "   ", startDate: "2027-02-01", endDate: "2027-07-01" });
    expect(errorsOf(result)).toEqual({ name: "Informe o nome do semestre." });
  });

  it("refuses dates that do not exist", () => {
    const result = termSchema.safeParse({ name: "x", startDate: "2027-02-30", endDate: "2027-07-01" });
    expect(errorsOf(result).startDate).toBe("Informe uma data de início válida.");
  });

  it.each([
    ["before", "2027-01-01"],
    ["equal", "2027-02-01"],
  ])("refuses an end date %s the start", (_, endDate) => {
    const result = termSchema.safeParse({ name: "x", startDate: "2027-02-01", endDate });
    expect(errorsOf(result)).toEqual({
      endDate: "O fim do semestre precisa ser depois do início.",
    });
  });

  it("limits the name length", () => {
    const result = termSchema.safeParse({ name: "x".repeat(41), startDate: "2027-02-01", endDate: "2027-07-01" });
    expect(errorsOf(result).name).toMatch(/até 40/);
  });
});

describe("courseSchema", () => {
  it("accepts a course without professor", () => {
    expect(courseSchema.parse({ name: " Cálculo I " })).toEqual({ name: "Cálculo I", professor: null });
  });

  it("turns an empty professor into null and trims a filled one", () => {
    expect(courseSchema.parse({ name: "Física", professor: "  " }).professor).toBeNull();
    expect(courseSchema.parse({ name: "Física", professor: " Ana Lima " }).professor).toBe("Ana Lima");
  });

  it("requires a name", () => {
    expect(errorsOf(courseSchema.safeParse({ name: "" }))).toEqual({
      name: "Informe o nome da disciplina.",
    });
  });
});

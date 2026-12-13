import { describe, expect, it } from "vitest";
import {
  assessmentSchema,
  courseSchema,
  fieldErrors,
  holidaySchema,
  isRealDate,
  slotSchema,
  termSchema,
} from "../../src/domain/schemas";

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

const term = { startDate: "2026-08-05", endDate: "2026-12-11" };
const outside = "Escolha uma data dentro do semestre (05/08/2026 a 11/12/2026).";

describe("isRealDate", () => {
  it("uses toDayNumber: right shape is not enough", () => {
    expect(isRealDate("2026-02-28")).toBe(true);
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("2026-02-29")).toBe(false);
    expect(isRealDate("2026-02-30")).toBe(false);
    expect(isRealDate("2026-13-01")).toBe(false);
    expect(isRealDate("2026-8-3")).toBe(false);
  });
});

describe("slotSchema", () => {
  const base = { weekday: "1", startTime: "08:00", endTime: "10:00" };

  it("reads the form: number weekday, empty optional fields become null", () => {
    expect(
      slotSchema(term).parse({ ...base, location: "  ", validFrom: "", validUntil: "" }),
    ).toEqual({ weekday: 1, startTime: "08:00", endTime: "10:00", location: null, validFrom: null, validUntil: null });
  });

  it("keeps location and validity", () => {
    expect(
      slotSchema(term).parse({ ...base, location: " sala 12 ", validFrom: "2026-10-05", validUntil: "2026-10-05" }),
    ).toMatchObject({ location: "sala 12", validFrom: "2026-10-05", validUntil: "2026-10-05" });
  });

  it.each(["0", "8", "", "x"])("refuses weekday %j", (weekday) => {
    expect(errorsOf(slotSchema(term).safeParse({ ...base, weekday })).weekday).toBe("Escolha o dia da semana.");
  });

  it.each(["8:00", "24:00", "08:60", ""])("refuses start time %j", (startTime) => {
    expect(errorsOf(slotSchema(term).safeParse({ ...base, startTime })).startTime).toBe(
      "Informe a hora de início (HH:MM).",
    );
  });

  it("refuses an end that is not after the start", () => {
    expect(errorsOf(slotSchema(term).safeParse({ ...base, endTime: "08:00" })).endTime).toBe(
      "A aula precisa terminar depois de começar.",
    );
  });

  it("refuses validity dates that do not exist or fall outside the term", () => {
    expect(errorsOf(slotSchema(term).safeParse({ ...base, validFrom: "2026-09-31" })).validFrom).toBe(
      "Informe uma data de início da validade válida.",
    );
    expect(errorsOf(slotSchema(term).safeParse({ ...base, validUntil: "2027-01-10" })).validUntil).toBe(outside);
  });

  it("refuses a validity that ends before it starts", () => {
    const result = slotSchema(term).safeParse({ ...base, validFrom: "2026-10-05", validUntil: "2026-10-04" });
    expect(errorsOf(result).validUntil).toBe("O fim da validade precisa ser no mesmo dia ou depois do início.");
  });
});

describe("holidaySchema", () => {
  it("accepts a holiday inside the term", () => {
    expect(holidaySchema(term).parse({ title: " Independência ", date: "2026-09-07" })).toEqual({
      title: "Independência",
      date: "2026-09-07",
    });
  });

  it("refuses a missing name, a date that does not exist and one outside the term", () => {
    expect(errorsOf(holidaySchema(term).safeParse({ title: "", date: "2026-09-07" })).title).toBe(
      "Informe o nome do feriado.",
    );
    expect(errorsOf(holidaySchema(term).safeParse({ title: "x", date: "2026-11-31" })).date).toBe(
      "Informe uma data de feriado válida.",
    );
    expect(errorsOf(holidaySchema(term).safeParse({ title: "x", date: "2026-12-25" })).date).toBe(outside);
  });
});

describe("assessmentSchema", () => {
  it("turns the weight in percent into a fraction", () => {
    expect(assessmentSchema(term).parse({ name: "P1", kind: "exam", date: "2026-10-02", weight: "30" })).toEqual({
      name: "P1",
      kind: "exam",
      date: "2026-10-02",
      weight: 0.3,
    });
    expect(assessmentSchema(term).parse({ name: "T1", kind: "assignment", weight: "12,5" }).weight).toBe(0.125);
  });

  it("accepts no date and no weight (the plan may not say)", () => {
    expect(assessmentSchema(term).parse({ name: "T1", kind: "assignment", date: "", weight: "" })).toMatchObject({
      date: null,
      weight: null,
    });
  });

  it.each(["0", "101", "-5", "30%", "abc"])("refuses weight %j", (weight) => {
    expect(errorsOf(assessmentSchema(term).safeParse({ name: "P1", kind: "exam", weight })).weight).toBe(
      "Informe o peso em %, de 0 a 100 (ex.: 30).",
    );
  });

  it("refuses an unknown kind and a date outside the term", () => {
    expect(errorsOf(assessmentSchema(term).safeParse({ name: "P1", kind: "holiday" })).kind).toBe(
      "Escolha se é prova ou trabalho.",
    );
    expect(errorsOf(assessmentSchema(term).safeParse({ name: "P1", kind: "exam", date: "2026-08-04" })).date).toBe(
      outside,
    );
  });
});

import { describe, expect, it } from "vitest";
import { brazilianHolidays, brazilianHolidaysBetween, easterSunday } from "../../src/domain/br-holidays";

describe("easterSunday", () => {
  it.each([
    [2000, "2000-04-23"],
    [2019, "2019-04-21"],
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
    [2028, "2028-04-16"],
    [2038, "2038-04-25"], // latest possible date
    [2285, "2285-03-22"], // earliest possible date
  ])("is right for %i", (year, date) => {
    expect(easterSunday(year)).toBe(date);
  });
});

const list = (year: number) => brazilianHolidays(year).map((h) => [h.date, h.title, h.optional]);

describe("brazilianHolidays", () => {
  it("lists 2026, sorted by date", () => {
    expect(list(2026)).toEqual([
      ["2026-01-01", "Confraternização Universal", false],
      ["2026-02-16", "Carnaval (segunda-feira)", true],
      ["2026-02-17", "Carnaval (terça-feira)", true],
      ["2026-04-03", "Sexta-feira Santa", false],
      ["2026-04-21", "Tiradentes", false],
      ["2026-05-01", "Dia do Trabalho", false],
      ["2026-06-04", "Corpus Christi", true],
      ["2026-09-07", "Independência do Brasil", false],
      ["2026-10-12", "Nossa Senhora Aparecida", false],
      ["2026-11-02", "Finados", false],
      ["2026-11-15", "Proclamação da República", false],
      ["2026-11-20", "Dia Nacional de Zumbi e da Consciência Negra", false],
      ["2026-12-25", "Natal", false],
    ]);
  });

  it("moves the Easter holidays in 2027", () => {
    const dates = brazilianHolidays(2027).map((h) => h.date);
    expect(dates).toEqual(expect.arrayContaining(["2027-02-08", "2027-02-09", "2027-03-26", "2027-05-27"]));
    expect(dates).toHaveLength(13);
  });

  it("has 20/11 only from 2024 on (Lei 14.759/2023)", () => {
    expect(brazilianHolidays(2023).map((h) => h.date)).not.toContain("2023-11-20");
    expect(brazilianHolidays(2024).map((h) => h.date)).toContain("2024-11-20");
  });
});

describe("brazilianHolidaysBetween", () => {
  it("keeps only the ones inside the term, both ends included", () => {
    expect(brazilianHolidaysBetween("2026-08-05", "2026-12-11").map((h) => h.date)).toEqual([
      "2026-09-07",
      "2026-10-12",
      "2026-11-02",
      "2026-11-15",
      "2026-11-20",
    ]);
    expect(brazilianHolidaysBetween("2026-09-07", "2026-09-07")).toHaveLength(1);
  });

  it("crosses the turn of the year", () => {
    expect(brazilianHolidaysBetween("2026-11-30", "2027-02-26").map((h) => h.date)).toEqual([
      "2026-12-25",
      "2027-01-01",
      "2027-02-08",
      "2027-02-09",
    ]);
  });
});

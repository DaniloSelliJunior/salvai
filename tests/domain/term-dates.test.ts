import { describe, expect, it } from "vitest";
import { type TermDatesChange, termDatesChangeMessage, termDatesNotice } from "@/domain/term-dates";

describe("termDatesNotice", () => {
  const TODAY = "2026-12-23";
  const SHORT = ["Este semestre tem menos de 2 meses.", "Confira as datas."];
  const LONG = ["Este semestre tem mais de 8 meses.", "Confira as datas."];

  it.each([
    ["2027-02-01", "2027-03-31", []], // exactly 2 months
    ["2027-02-01", "2027-03-30", SHORT],
    ["2027-02-01", "2027-09-30", []], // exactly 8 months
    ["2027-02-01", "2027-10-01", LONG],
    ["2026-12-31", "2027-02-27", []], // 31/12 + 2 months = the last day of February
    ["2026-12-31", "2027-02-26", SHORT],
    ["2027-02-10", "2027-07-01", []],
    ["2026-08-01", TODAY, []], // the last day is still inside
  ])("%s to %s", (start, end, lines) => {
    expect(termDatesNotice(start, end, TODAY)).toEqual(lines);
  });

  it("a term already over, alone or with a strange length", () => {
    expect(termDatesNotice("2026-02-01", "2026-07-01", TODAY)).toEqual(["Este semestre já terminou, em 01/07/2026.", "Confira as datas."]);
    expect(termDatesNotice("2026-02-01", "2026-02-20", TODAY)).toEqual([
      "Este semestre tem menos de 2 meses.",
      "Este semestre já terminou, em 20/02/2026.",
      "Confira as datas.",
    ]);
  });

  it("says nothing while the dates are not usable: the form has its own errors", () => {
    for (const [start, end] of [["", "2027-07-01"], ["2027-02-01", "2"], ["2027-02-30", "2027-07-01"], ["2027-07-01", "2027-02-01"]])
      expect(termDatesNotice(start, end, TODAY)).toEqual([]);
  });
});

describe("termDatesChangeMessage", () => {
  const change = (some: Partial<TermDatesChange>, marks = 0, hours = 0): TermDatesChange => ({
    lessons: 0,
    assessments: 0,
    holidays: 0,
    lostMarks: { lessons: marks, withCorrectedHours: hours },
    ...some,
  });
  it.each([
    [
      change({ lessons: 12, assessments: 2, holidays: 1 }, 3),
      "12 aulas deixam de existir (3 com presença marcada). 2 avaliações e 1 feriado ficam fora do semestre, mas continuam no app. Nada foi alterado ainda.",
    ],
    [change({ lessons: 1 }, 1), "1 aula deixa de existir (com presença marcada). Nada foi alterado ainda."],
    [change({ lessons: 5 }, 2, 1), "5 aulas deixam de existir (2 com presença ou horas corrigidas). Nada foi alterado ainda."],
    [change({ lessons: 5 }), "5 aulas deixam de existir. Nada foi alterado ainda."],
    [change({ assessments: 1 }), "1 avaliação fica fora do semestre, mas continua no app. Nada foi alterado ainda."],
    [change({ holidays: 3 }), "3 feriados ficam fora do semestre, mas continuam no app. Nada foi alterado ainda."],
  ])("%#", (given, message) => expect(termDatesChangeMessage(given)).toBe(message));
});

import { describe, expect, it } from "vitest";
import {
  parseDateText,
  parseDropText,
  parseGradeValueText,
  parseScaleText,
  parseTimeText,
  parseWeightText,
  parseMinimumAttendanceText,
  parseWorkloadText,
} from "@/domain/transcribed-values";

const term = { startDate: "2026-08-03", endDate: "2026-12-11" };
const crossing = { startDate: "2026-11-02", endDate: "2027-02-26" };

describe("parseTimeText", () => {
  it.each([
    ["08:00", "08:00"],
    ["8:00", "08:00"],
    [" 13:30 ", "13:30"],
    ["8h", "08:00"],
    ["8h30", "08:30"],
    ["08h00", "08:00"],
  ])("reads %s as %s", (text, time) => expect(parseTimeText(text)).toBe(time));

  it.each(["25:00", "08:60", "8", "manhã", "8:", "08:00-10:00"])("refuses %s", (text) =>
    expect(parseTimeText(text)).toBeNull(),
  );
});

describe("parseDateText", () => {
  it("reads dd/mm/aaaa and ISO as they are", () => {
    expect(parseDateText("06/11/2026", term)).toEqual({ kind: "date", date: "2026-11-06", outsideTerm: false });
    expect(parseDateText("2026-11-06", term)).toEqual({ kind: "date", date: "2026-11-06", outsideTerm: false });
  });

  it("gives dd/mm the year that puts it inside the term", () => {
    expect(parseDateText("02/10", term)).toEqual({ kind: "date", date: "2026-10-02", outsideTerm: false });
    expect(parseDateText("2.10", term)).toEqual({ kind: "date", date: "2026-10-02", outsideTerm: false });
  });

  it("finds the right year in a term that crosses the new year", () => {
    expect(parseDateText("20/11", crossing)).toMatchObject({ date: "2026-11-20", outsideTerm: false });
    expect(parseDateText("15/02", crossing)).toMatchObject({ date: "2027-02-15", outsideTerm: false });
  });

  it("uses the year of the term start and reports outside when no year fits", () => {
    expect(parseDateText("15/01", term)).toEqual({ kind: "date", date: "2026-01-15", outsideTerm: true });
  });

  it("keeps a date with a year outside the term, reported as outside", () => {
    expect(parseDateText("15/02/2027", term)).toEqual({ kind: "date", date: "2027-02-15", outsideTerm: true });
  });

  it("takes one date with words around it", () => {
    expect(parseDateText("qua, 02/10 (em sala)", term)).toMatchObject({ date: "2026-10-02" });
  });

  it.each(["semana 5", "", "02/10 a 06/10", "31/02", "02/10/26", "32/10", "a combinar"])(
    "does not recognize %j",
    (text) => expect(parseDateText(text, term)).toEqual({ kind: "unrecognized" }),
  );

  it("takes the same date written twice", () => {
    expect(parseDateText("02/10 (02/10/2026)", term)).toMatchObject({ date: "2026-10-02" });
  });
});

describe("parseWeightText", () => {
  it.each([
    ["30%", 0.3],
    ["30 %", 0.3],
    ["12,5%", 0.125],
    ["100%", 1],
    ["0,3", 0.3],
    ["0.25", 0.25],
    ["peso 30%", 0.3],
    ["Peso: 30%", 0.3],
    ["peso:30 %", 0.3],
    ["peso 0,3", 0.3],
    ["40% da média final", 0.4],
    ["peso 40% da média final", 0.4],
    ["40% da nota final", 0.4],
    ["25% da média", 0.25],
    ["25% da nota", 0.25],
    ["40% da media final", 0.4],
  ])("reads %s as %s", (text, fraction) => expect(parseWeightText(text)).toEqual({ kind: "weight", fraction }));

  it.each(["120%", "0%", "0,0", "peso 0%", "120% da média final"])("calls %s invalid", (text) =>
    expect(parseWeightText(text)).toEqual({ kind: "invalid" }),
  );

  it.each([
    "peso 3",
    "3,0 pontos",
    "30",
    "1",
    "1,5",
    "metade",
    "30%%",
    "peso 30",
    "peso: 3,0 pontos",
    "peso peso 30%",
    "10% da nota do projeto",
    "40% da média final + bônus",
    "0,3 da média final",
    "30% e 40%",
    "da média final",
  ])("does not recognize %s", (text) =>
    expect(parseWeightText(text)).toEqual({ kind: "unrecognized" }),
  );
});

describe("parseScaleText", () => {
  it.each([
    ["0 a 10", 10],
    ["nota de 0 a 100", 100],
    ["de 0,0 a 10,0", 10],
    ["0-10", 10],
    ["0 (zero) a 10 (dez)", 10],
    ["10", 10],
    ["nota máxima: 10", 10],
    ["até 10 pontos", 10],
  ])("reads %j as %s", (text, max) => expect(parseScaleText(text)).toBe(max));

  it.each(["conceito A a E", "0 a 100%", "5 a 10", "média das 3 notas", "0", "0 a 0", ""])("does not recognize %j", (text) =>
    expect(parseScaleText(text)).toBeNull(),
  );
});

describe("parseGradeValueText", () => {
  it.each([
    ["6,0", 6],
    ["média 5", 5],
    ["maior ou igual a 6.5", 6.5],
    ["≥6,0", 6],
    ["4,0 na P2", 4],
  ])("reads %j as %s", (text, value) => expect(parseGradeValueText(text)).toBe(value));

  it.each(["60%", "5,0 ou 6,0", "P2", "seis", "6,0 e 75% de presença", ""])("does not recognize %j", (text) =>
    expect(parseGradeValueText(text)).toBeNull(),
  );
});

describe("parseDropText", () => {
  it.each([
    ["a menor nota é descartada", 1],
    ["descarta-se a pior", 1],
    ["uma nota é descartada: a menor", 1],
    ["2", 2],
    ["as duas menores notas", 2],
    ["as 3 menores notas saem", 3],
  ])("reads %j as %i", (text, count) => expect(parseDropText(text)).toBe(count));

  it.each(["as menores notas", "a menor das 5 notas", "2 das 5 notas", "0", "algumas", ""])("does not recognize %j", (text) =>
    expect(parseDropText(text)).toBeNull(),
  );
});

describe("parseWorkloadText", () => {
  it.each([
    ["60 h", 60],
    ["60h", 60],
    [" 60 hs ", 60],
    ["60 horas", 60],
    ["60 HORAS", 60],
    ["60 horas-aula", 60],
    ["72 horas/aula", 72],
    ["60 horas aula", 60],
    ["60 h/a", 60],
    ["120 hora-aula", 120],
    ["Carga horária: 60 h", 60],
    ["carga horaria total: 60 horas", 60],
  ])("reads %s as %i hours", (text, hours) => expect(parseWorkloadText(text)).toEqual({ kind: "workload", hours }));

  it.each([
    "60",
    "4 créditos",
    "4 créditos (60 h)",
    "60 h semanais",
    "4 h por semana",
    "40 h + 20 h",
    "60 a 72 horas",
    "67,5 h",
    "0 h",
    "-60 h",
    "sessenta horas",
    "60 min",
    "",
  ])("does not recognize %j", (text) => expect(parseWorkloadText(text)).toEqual({ kind: "unrecognized" }));
});

describe("parseMinimumAttendanceText", () => {
  it.each<[string, number, number | null]>([
    ["Frequência mínima de 75%.", 75, null],
    ["PRESENÇA MÍNIMA: 75 %", 75, null],
    ["É exigida a presença em 75,5% das aulas.", 75.5, null],
    ["Mínimo de 75% (setenta e cinco por cento) de frequência", 75, null],
    ["Setenta e cinco (75 por cento) de assiduidade", 75, null],
    ["Reprovado com mais de 25% de faltas.", 75, 25],
    ["Limite de faltas: 25%", 75, 25],
    ["O aluno que faltar a mais de 20% das aulas está reprovado.", 80, 20],
    ["Frequência mínima de 75%, ou seja, no máximo 25% de faltas.", 75, null],
    ["Até 15 horas de falta. Frequência mínima de 75%.", 75, null],
    ["Reprova por falta quem tiver menos de 75% de presença", 75, null],
  ])("%s", (text, percent, absences) => {
    expect(parseMinimumAttendanceText(text)).toEqual({ kind: "attendance", percent, absences });
  });

  it.each([
    "No máximo 15 horas de falta.",
    "Conforme o regimento.",
    "Mínimo de 75%.", // of what?
    "Frequência mínima de 75% na teoria e 80% de presença no laboratório.",
    "Reprovado por falta quem não tiver 75% das aulas.",
    "A frequência vale 10% da nota.",
    "Frequência de 175%",
    "",
  ])("does not guess: %j", (text) => {
    expect(parseMinimumAttendanceText(text)).toEqual({ kind: "unrecognized" });
  });
});

import { describe, expect, it } from "vitest";
import type { ReadingStatus } from "@/domain/ai-reading";
import { type CourseContents, courseRemovalLines, fileRemovalLines, termRemovalLines } from "@/domain/removal-text";

describe("fileRemovalLines", () => {
  const FIRST = "O arquivo sai do app e não dá para desfazer.";
  it("only says what applies, in the right number", () => {
    expect(fileRemovalLines({ assessments: 0, planRule: false }, null)).toEqual([FIRST]);
    expect(fileRemovalLines({ assessments: 1, planRule: false }, null)).toEqual([
      FIRST,
      "A avaliação lida dele continua, mas sem o link para o arquivo.",
    ]);
    expect(fileRemovalLines({ assessments: 2, planRule: true }, null)).toEqual([
      FIRST,
      "As 2 avaliações lidas dele continuam, mas sem o link para o arquivo.",
      "A regra copiada do plano deixa de aparecer.",
    ]);
  });

  it("says that an open reading goes too, in each state", () => {
    const line = (reading: ReadingStatus) =>
      fileRemovalLines({ assessments: 0, planRule: false }, reading)[1];
    expect(line("pending")).toBe("A leitura que está na fila sai junto.");
    expect(line("running")).toBe(
      "A IA está lendo este arquivo. A leitura sai junto, mas só dá para apagar quando ela terminar.",
    );
    expect(line("awaiting_review")).toBe("A leitura que espera a sua revisão sai junto, e nada dela será cadastrado.");
    expect(line("completed")).toBeUndefined();
  });
});

describe("courseRemovalLines", () => {
  const empty: CourseContents = { assessments: 0, graded: 0, slots: 0, lessons: 0, typed: 0, withCorrectedHours: 0, rule: false, workload: false, minimumAttendance: false, files: 0 };
  const lines = (some: Partial<CourseContents>) => courseRemovalLines({ ...empty, ...some });

  it("counts everything that goes, and says the files stay", () => {
    expect(lines({ assessments: 3, graded: 2, slots: 2, lessons: 34, typed: 5, rule: true, files: 4 })).toEqual([
      "Saem: 3 avaliações (2 com nota), o horário, 34 aulas (5 com presença marcada) e a regra da média.",
      "Os 4 arquivos ficam guardados no semestre. Não dá para desfazer.",
    ]);
  });

  it("singular, and only what there is", () => {
    expect(lines({ assessments: 1, graded: 1, files: 1 })).toEqual([
      "Sai: 1 avaliação (com nota).",
      "O arquivo fica guardado no semestre. Não dá para desfazer.",
    ]);
    expect(lines({ assessments: 2 })[0]).toBe("Saem: 2 avaliações.");
    expect(lines({ rule: true })[0]).toBe("Sai: a regra da média.");
    expect(lines({ slots: 1, lessons: 1, typed: 1 })[0]).toBe("Saem: o horário e 1 aula (com presença marcada).");
    expect(lines({})).toEqual(["Não dá para desfazer."]);
  });

  it("names the workload and the minimum attendance when they are filled in", () => {
    expect(lines({ workload: true })[0]).toBe("Sai: a carga horária.");
    expect(lines({ rule: true, workload: true, minimumAttendance: true })[0]).toBe(
      "Saem: a regra da média, a carga horária e a presença mínima.",
    );
  });

  it("does not call corrected hours a presence", () => {
    expect(lines({ slots: 1, lessons: 9, typed: 2, withCorrectedHours: 1 })[0]).toBe(
      "Saem: o horário e 9 aulas (2 com presença ou horas corrigidas).",
    );
  });
});

it("termRemovalLines says the holidays go too", () => {
  const FIRST = "O semestre sai do app e não dá para desfazer.";
  expect(termRemovalLines({ holidays: 0 })).toEqual([FIRST]);
  expect(termRemovalLines({ holidays: 1 })).toEqual([FIRST, "O feriado cadastrado nele sai junto."]);
  expect(termRemovalLines({ holidays: 9 })).toEqual([FIRST, "Os 9 feriados cadastrados nele saem junto."]);
});

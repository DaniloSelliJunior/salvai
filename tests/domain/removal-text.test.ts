import { describe, expect, it } from "vitest";
import { fileRemovalLines } from "@/domain/removal-text";

describe("fileRemovalLines", () => {
  const FIRST = "O arquivo sai do app e não dá para desfazer.";
  it("only says what applies, in the right number", () => {
    expect(fileRemovalLines({ assessments: 0, planRule: false })).toEqual([FIRST]);
    expect(fileRemovalLines({ assessments: 1, planRule: false })).toEqual([
      FIRST,
      "A avaliação lida dele continua, mas sem o link para o arquivo.",
    ]);
    expect(fileRemovalLines({ assessments: 2, planRule: true })).toEqual([
      FIRST,
      "As 2 avaliações lidas dele continuam, mas sem o link para o arquivo.",
      "A regra copiada do plano deixa de aparecer.",
    ]);
  });
});

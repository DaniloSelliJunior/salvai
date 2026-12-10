import { describe, expect, it } from "vitest";
import { courseInitials } from "../../src/domain/course-initials";

describe("courseInitials", () => {
  it("takes the first letter of each word, skipping connecting words", () => {
    expect(courseInitials("Projeto e Análise de Algoritmos")).toBe("PAA");
    expect(courseInitials("Teoria da Computação")).toBe("TC");
    expect(courseInitials("Banco de Dados")).toBe("BD");
  });

  it("keeps numbers and roman numerals whole", () => {
    expect(courseInitials("Arquitetura e Organização de Computadores 2")).toBe("AOC2");
    expect(courseInitials("Cálculo I")).toBe("CI");
    expect(courseInitials("Física III")).toBe("FIII");
  });

  it("uses two letters for a single word, without accents", () => {
    expect(courseInitials("Cálculo")).toBe("CA");
    expect(courseInitials("álgebra")).toBe("AL");
  });

  it("never passes four characters", () => {
    expect(courseInitials("Tópicos Avançados em Engenharia de Software Livre")).toHaveLength(4);
  });

  it("does not break on names made only of connecting words or symbols", () => {
    expect(courseInitials("de")).toBe("DE");
    expect(courseInitials("---")).toBe("?");
  });
});

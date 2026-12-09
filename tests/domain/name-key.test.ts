import { describe, expect, it } from "vitest";
import { nameFields, nameKey } from "../../src/domain/name-key";

describe("nameKey", () => {
  it("trims, removes accents and lowercases", () => {
    expect(nameKey("  Cálculo I ")).toBe("calculo i");
  });

  it("treats accented and plain spellings as the same name", () => {
    expect(nameKey("Programação")).toBe(nameKey("programacao"));
    expect(nameKey("ÁLGEBRA LINEAR")).toBe(nameKey("álgebra linear"));
  });

  it("joins repeated inner spaces, tabs and line breaks into one space", () => {
    expect(nameKey("Cálculo   I")).toBe("calculo i");
    expect(nameKey("Cálculo\t\nI")).toBe("calculo i");
    expect(nameKey("Cálculo   I")).toBe(nameKey("calculo i"));
  });

  it("keeps digits and punctuation", () => {
    expect(nameKey("2027/1 - Verão")).toBe("2027/1 - verao");
  });
});

describe("nameFields", () => {
  it("stores the name without outer spaces, keeping inner spacing and accents", () => {
    expect(nameFields("  Cálculo   I ")).toEqual({
      name: "Cálculo   I",
      nameKey: "calculo i",
    });
  });
});

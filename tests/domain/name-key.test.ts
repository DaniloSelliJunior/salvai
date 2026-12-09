import { describe, expect, it } from "vitest";
import { nameKey } from "../../src/domain/name-key";

describe("nameKey", () => {
  it("trims, removes accents and lowercases", () => {
    expect(nameKey("  Cálculo I ")).toBe("calculo i");
  });

  it("treats accented and plain spellings as the same name", () => {
    expect(nameKey("Programação")).toBe(nameKey("programacao"));
    expect(nameKey("ÁLGEBRA LINEAR")).toBe(nameKey("álgebra linear"));
  });

  it("keeps inner spaces and digits", () => {
    expect(nameKey("2027/1  extra")).toBe("2027/1  extra");
  });
});

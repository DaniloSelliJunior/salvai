import { describe, expect, it } from "vitest";
import { brTextToIso, dateFieldValue, dateTextProblem, isoToBrText, maskDateText } from "../../src/lib/date-text";

describe("maskDateText", () => {
  it.each([
    ["1", "1"],
    ["15", "15"],
    ["150", "15/0"],
    ["1503", "15/03"],
    ["15032", "15/03/2"],
    ["15032027", "15/03/2027"],
    ["150320279", "15/03/2027"], // never more than 8 digits
  ])("formats %s as %s while typing", (raw, masked) => {
    expect(maskDateText(raw)).toBe(masked);
  });

  it("does not double a typed or pasted slash", () => {
    expect(maskDateText("15/")).toBe("15");
    expect(maskDateText("15/03/2027")).toBe("15/03/2027");
    expect(maskDateText("15//03")).toBe("15/03");
  });

  it("never ends in a slash, so Backspace removes digits", () => {
    // "15/03/2" minus the last character is "15/03/", which goes back to "15/03".
    expect(maskDateText("15/03/")).toBe("15/03");
  });

  it("converts a pasted ISO date instead of scrambling it", () => {
    expect(maskDateText("2027-03-15")).toBe("15/03/2027");
  });

  it("drops letters and spaces", () => {
    expect(maskDateText(" 15 de 03 de 2027")).toBe("15/03/2027");
  });
});

describe("brTextToIso and isoToBrText", () => {
  it("converts real dates both ways", () => {
    expect(brTextToIso("15/03/2027")).toBe("2027-03-15");
    expect(brTextToIso("29/02/2028")).toBe("2028-02-29");
    expect(isoToBrText("2027-03-15")).toBe("15/03/2027");
  });

  it.each(["31/02/2027", "29/02/2027", "15/13/2027", "15/03/27", "1/3/2027", ""])("refuses %j", (text) => {
    expect(brTextToIso(text)).toBeNull();
  });

  it("keeps text that is not ISO as it is (what the server refused)", () => {
    expect(isoToBrText("31/02/2027")).toBe("31/02/2027");
    expect(isoToBrText("")).toBe("");
  });
});

describe("dateFieldValue", () => {
  it("sends the ISO date, nothing for an empty field, and the text when it is not a date", () => {
    expect(dateFieldValue("15/03/2027")).toBe("2027-03-15");
    expect(dateFieldValue("  ")).toBe("");
    expect(dateFieldValue("31/02/2027")).toBe("31/02/2027");
    expect(dateFieldValue("15/03")).toBe("15/03");
  });
});

describe("dateTextProblem", () => {
  const min = "2026-08-05";
  const max = "2026-12-11";

  it("accepts an empty field and a date inside the limits", () => {
    expect(dateTextProblem("", min, max)).toBeUndefined();
    expect(dateTextProblem("05/08/2026", min, max)).toBeUndefined();
    expect(dateTextProblem("11/12/2026", min, max)).toBeUndefined();
  });

  it("explains an incomplete or nonexistent date", () => {
    expect(dateTextProblem("15/03", min, max)).toBe("Data inválida. Use dd/mm/aaaa, por exemplo 15/03/2027.");
    expect(dateTextProblem("31/09/2026", min, max)).toBe("Data inválida. Use dd/mm/aaaa, por exemplo 15/03/2027.");
  });

  it("names the term limits for a date outside them", () => {
    expect(dateTextProblem("04/08/2026", min, max)).toBe(
      "Escolha uma data dentro do semestre (05/08/2026 a 11/12/2026).",
    );
    expect(dateTextProblem("12/12/2026", min, max)).toBe(
      "Escolha uma data dentro do semestre (05/08/2026 a 11/12/2026).",
    );
  });

  it("has no limits when none are given", () => {
    expect(dateTextProblem("01/01/1990")).toBeUndefined();
  });
});

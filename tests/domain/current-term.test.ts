import { describe, expect, it } from "vitest";
import { localIsoDate, pickCurrentTerm } from "../../src/domain/current-term";

const t = (id: string, startDate: string, endDate: string) => ({ id, startDate, endDate });

describe("pickCurrentTerm", () => {
  it("picks the term that contains today", () => {
    const terms = [t("a", "2026-02-01", "2026-07-01"), t("b", "2026-08-01", "2026-12-15")];
    expect(pickCurrentTerm(terms, "2026-12-09")?.id).toBe("b");
  });

  it("counts the first and last day as inside the term", () => {
    const terms = [t("a", "2026-08-01", "2026-12-15")];
    expect(pickCurrentTerm(terms, "2026-08-01")?.id).toBe("a");
    expect(pickCurrentTerm(terms, "2026-12-15")?.id).toBe("a");
  });

  it("with overlapping terms, picks the one that started last", () => {
    const terms = [
      t("semestre", "2026-08-01", "2026-12-15"),
      t("curso-de-ferias", "2026-12-01", "2027-01-31"),
      t("anual", "2026-02-01", "2026-12-20"),
    ];
    expect(pickCurrentTerm(terms, "2026-12-09")?.id).toBe("curso-de-ferias");
  });

  it("when no term contains today, picks the one that started last", () => {
    const terms = [t("velho", "2025-02-01", "2025-07-01"), t("futuro", "2027-02-01", "2027-07-01")];
    expect(pickCurrentTerm(terms, "2026-12-09")?.id).toBe("futuro");
  });

  it("returns undefined when there are no terms", () => {
    expect(pickCurrentTerm([], "2026-12-09")).toBeUndefined();
  });
});

describe("localIsoDate", () => {
  it("uses the local date, not UTC", () => {
    // 23:30 local time stays on the same day.
    expect(localIsoDate(new Date(2026, 11, 9, 23, 30))).toBe("2026-12-09");
    expect(localIsoDate(new Date(2027, 0, 5, 0, 10))).toBe("2027-01-05");
  });
});

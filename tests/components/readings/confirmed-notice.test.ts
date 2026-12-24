import { describe, expect, it } from "vitest";
import { confirmedMessage } from "@/components/readings/confirmed-notice";

describe("confirmedMessage", () => {
  it("says what the confirmation saved", () => {
    expect(confirmedMessage({ confirmed: "schedule", count: "3" })).toBe(
      "3 horários salvos da leitura. As aulas já estão no calendário.",
    );
    const syllabus = (count: string, updated?: string) => confirmedMessage({ confirmed: "syllabus", count, updated });
    expect(syllabus("1")).toBe("1 avaliação adicionada.");
    expect(syllabus("3", "2")).toBe("3 avaliações adicionadas, 2 atualizadas.");
    expect(syllabus("2", "1")).toBe("2 avaliações adicionadas, 1 atualizada.");
    expect(syllabus("0", "1")).toBe("1 avaliação atualizada.");
    expect(syllabus("0", "0")).toBe("Leitura confirmada. Nenhuma avaliação mudou.");
    const withWorkload = (count: string) =>
      confirmedMessage({ confirmed: "syllabus", count, updated: "0", workload: "saved" });
    expect(withWorkload("0")).toBe("Leitura confirmada. Carga horária salva.");
    expect(withWorkload("2")).toBe("2 avaliações adicionadas.");
    const withRule = (query: object) => confirmedMessage({ confirmed: "syllabus", count: "0", updated: "0", rule: "saved", ...query });
    expect(withRule({})).toBe("Leitura confirmada. Regra de média salva.");
    expect(withRule({ workload: "saved" })).toBe("Leitura confirmada. Carga horária salva. Regra de média salva.");
    expect(withRule({ workload: "saved", course: "saved" })).toBe("Leitura confirmada. Dados da disciplina salvos. Regra de média salva.");
    expect(withRule({ count: "2" })).toBe("2 avaliações adicionadas. Regra de média salva.");
  });

  it("shows nothing for anything else in the URL", () => {
    expect(confirmedMessage({})).toBeNull();
    expect(confirmedMessage({ confirmed: "schedule", count: "0" })).toBeNull();
    expect(confirmedMessage({ confirmed: "schedule", count: "x" })).toBeNull();
    expect(confirmedMessage({ confirmed: "syllabus", count: "1", updated: "x" })).toBeNull();
    expect(confirmedMessage({ confirmed: "syllabus" })).toBeNull();
    expect(confirmedMessage({ confirmed: "other", count: "2" })).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { confirmedMessage } from "@/components/readings/confirmed-notice";

describe("confirmedMessage", () => {
  it("says what the confirmation saved", () => {
    expect(confirmedMessage({ confirmed: "schedule", count: "3" })).toBe(
      "3 horários salvos da leitura. As aulas já estão no calendário.",
    );
    expect(confirmedMessage({ confirmed: "syllabus", count: "1" })).toBe(
      "1 avaliação salva da leitura, com a página de origem.",
    );
  });

  it("shows nothing for anything else in the URL", () => {
    expect(confirmedMessage({})).toBeNull();
    expect(confirmedMessage({ confirmed: "schedule", count: "0" })).toBeNull();
    expect(confirmedMessage({ confirmed: "schedule", count: "x" })).toBeNull();
    expect(confirmedMessage({ confirmed: "other", count: "2" })).toBeNull();
  });
});

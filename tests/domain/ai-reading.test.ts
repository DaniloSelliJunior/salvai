import { describe, expect, it } from "vitest";
import { AI_MAX_FILE_BYTES, isReadingActive, readingBadge } from "@/domain/ai-reading";

describe("readingBadge", () => {
  it("names each state of a reading as the list shows it", () => {
    expect(readingBadge("pending")).toEqual({ label: "Na fila", tone: "default" });
    expect(readingBadge("running")).toEqual({ label: "Lendo", tone: "default" });
    expect(readingBadge("awaiting_review")).toEqual({ label: "Para revisar", tone: "uncertain" });
    expect(readingBadge("failed")).toEqual({ label: "Falhou", tone: "risk" });
    expect(readingBadge("completed")).toEqual({ label: "Confirmado", tone: "ok" });
  });

  it("shows nothing for a discarded reading: the file just stays", () => {
    expect(readingBadge("discarded")).toBeNull();
  });
});

describe("isReadingActive", () => {
  it("is true only while the reading can still change on its own", () => {
    expect(isReadingActive("pending")).toBe(true);
    expect(isReadingActive("running")).toBe(true);
    for (const status of ["awaiting_review", "failed", "completed", "discarded"] as const) {
      expect(isReadingActive(status)).toBe(false);
    }
  });
});

it("reads files up to 14 MB", () => {
  expect(AI_MAX_FILE_BYTES).toBe(14 * 1024 * 1024);
});

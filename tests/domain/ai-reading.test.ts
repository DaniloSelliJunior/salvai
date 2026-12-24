import { describe, expect, it } from "vitest";
import { offeredReadings, AI_MAX_FILE_BYTES, aboutText, isReadingActive, readingBadge, readingWait } from "@/domain/ai-reading";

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

describe("readingWait", () => {
  const NOW = 1_000_000;
  const job = (fields: Partial<Parameters<typeof readingWait>[0]>) => ({
    status: "pending" as const,
    attempts: 0,
    nextAttemptAt: null,
    errorKind: null,
    ...fields,
  });

  it("is reading while in the queue or running", () => {
    expect(readingWait(job({}), NOW, 5)).toEqual({ kind: "reading" });
    expect(readingWait(job({ status: "running", attempts: 2 }), NOW, 5)).toEqual({ kind: "reading" });
    // The wait is over: the processor takes it next.
    expect(readingWait(job({ attempts: 1, nextAttemptAt: new Date(NOW - 1) }), NOW, 5)).toEqual({ kind: "reading" });
  });

  it("is waiting after a failure, with the next attempt and when", () => {
    expect(
      readingWait(job({ attempts: 2, nextAttemptAt: new Date(NOW + 90_000), errorKind: "rate_limit" }), NOW, 5),
    ).toEqual({ kind: "waiting", inMs: 90_000, attempt: 3, maxAttempts: 5, rateLimit: true });
    expect(readingWait(job({ attempts: 1, nextAttemptAt: new Date(NOW + 1), errorKind: "server" }), NOW, 5)).toMatchObject({
      rateLimit: false,
      attempt: 2,
    });
  });
});

describe("aboutText", () => {
  it("rounds up to whole minutes", () => {
    expect(aboutText(30_000)).toBe("menos de 1 minuto");
    expect(aboutText(60_000)).toBe("1 minuto");
    expect(aboutText(61_000)).toBe("2 minutos");
  });
});

describe("offeredReadings", () => {
  const file = { mimeType: "application/pdf", sizeBytes: AI_MAX_FILE_BYTES, courseId: null };
  it("needs a type and a size the AI takes, and no reading open", () => {
    expect(offeredReadings(file, null, true)).toEqual(["schedule", "syllabus"]);
    expect(offeredReadings(file, null, false)).toEqual(["schedule"]);
    expect(offeredReadings({ ...file, courseId: "c1" }, "failed", true)).toEqual(["syllabus", "schedule"]);
    expect(offeredReadings({ ...file, sizeBytes: AI_MAX_FILE_BYTES + 1 }, null, true)).toEqual([]);
    expect(offeredReadings({ ...file, mimeType: "text/plain" }, null, true)).toEqual([]);
    expect(offeredReadings(file, "awaiting_review", true)).toEqual([]);
  });
});

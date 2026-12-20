import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MEASURE_CASES, SCHEDULE_SLOTS, scheduleImage } from "@/ai/measure-cases";
import { GrayCanvas, textPdf } from "@/ai/synthetic-files";
import { brDate } from "@/domain/draft-flag";
import { detectFileType } from "@/domain/file-signature";

const latin1 = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

describe("synthetic PDF", () => {
  it("has a cross-reference table that points at each object", () => {
    const body = latin1(textPdf([["Página um, com acentuação"], [{ bold: "Página dois" }]]));
    expect(body.startsWith("%PDF-1.4")).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(body)![1]);
    expect(body.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...body.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
    expect(offsets.length).toBeGreaterThan(5);
    offsets.forEach((offset, index) => expect(body.slice(offset).startsWith(`${index + 1} 0 obj`)).toBe(true));
    expect(body).toContain("/Count 2");
    expect(body).toContain("(Página um, com acentuação) Tj"); // Latin-1 bytes, WinAnsiEncoding
  });

  it("escapes parentheses and refuses characters outside Latin-1", () => {
    expect(latin1(textPdf([["Prova (P1)"]]))).toContain("(Prova \\(P1\\)) Tj");
    expect(() => textPdf([["P1 – 02/10"]])).toThrow(/Latin-1/); // en dash
  });

  it("is accepted by the upload check as a PDF", () => {
    expect(detectFileType(textPdf([["x"]]))).toBe("application/pdf");
  });
});

describe("synthetic timetable image", () => {
  it("is a valid grayscale PNG with the size in its header", () => {
    const { bytes, mimeType } = scheduleImage();
    expect(mimeType).toBe("image/png");
    expect(detectFileType(bytes)).toBe("image/png");
    const buffer = Buffer.from(bytes);
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    const idatLength = buffer.readUInt32BE(33);
    expect(buffer.toString("ascii", 37, 41)).toBe("IDAT");
    const rows = inflateSync(buffer.subarray(41, 41 + idatLength));
    expect(rows.length).toBe(height * (width + 1));
    expect(rows.some((value) => value === 0)).toBe(true); // there is text
  });

  it("refuses a character the pixel font does not have", () => {
    expect(() => new GrayCanvas(10, 10).text(0, 0, "Á", 1)).toThrow(/glifo/);
  });

  it("has one row per distinct pair of times", () => {
    const fewer = scheduleImage(SCHEDULE_SLOTS.slice(0, 1));
    expect(Buffer.from(fewer.bytes).readUInt32BE(20)).toBeLessThan(Buffer.from(scheduleImage().bytes).readUInt32BE(20));
  });
});

describe("answer keys match their files", () => {
  for (const testCase of MEASURE_CASES) {
    if (testCase.flow !== "syllabus") continue;
    it(`${testCase.id}: every expected date and weight is written in the PDF`, () => {
      const text = latin1(testCase.file().bytes);
      for (const want of testCase.expected.assessments) {
        const dates = (Array.isArray(want.date) ? want.date : [want.date]).filter((date) => date !== null);
        for (const date of dates) expect(text).toContain(brDate(date!).slice(0, 5));
        if (want.weight !== null) expect(text).toContain(`${String(want.weight * 100).replace(".", ",")}%`);
      }
      for (const literal of testCase.expected.literals) {
        for (const piece of literal.mustContain) expect(text.toLowerCase()).toContain(piece.toLowerCase());
      }
    });
  }

  it("the plan without dates writes no date next to its assessments", () => {
    const testCase = MEASURE_CASES.find((c) => c.id === "sem-datas")!;
    const lines = latin1(testCase.file().bytes).split("\n").filter((line) => /peso \d/.test(line));
    expect(lines.length).toBe(3);
    for (const line of lines) expect(line).not.toMatch(/\d{2}\/\d{2}/);
  });
});

import { describe, expect, it } from "vitest";
import {
  detectFileType,
  PDF_HEADER_WINDOW,
} from "../../src/domain/file-signature";
import { sampleFiles } from "../helpers/files";

describe("detectFileType", () => {
  it.each([
    ["pdf", "application/pdf"],
    ["jpeg", "image/jpeg"],
    ["png", "image/png"],
    ["webp", "image/webp"],
  ] as const)("recognizes %s by its first bytes", (kind, mime) => {
    expect(detectFileType(sampleFiles[kind])).toBe(mime);
  });

  it.each(["docx", "heic"] as const)("refuses %s", (kind) => {
    expect(detectFileType(sampleFiles[kind])).toBeNull();
  });

  it("refuses an empty file and a truncated signature", () => {
    expect(detectFileType(new Uint8Array())).toBeNull();
    expect(detectFileType(new Uint8Array([0x89, 0x50, 0x4e]))).toBeNull();
  });

  it("refuses RIFF files that are not WebP (e.g. WAV audio)", () => {
    const wav = new Uint8Array([...sampleFiles.webp]);
    wav.set(Array.from("WAVE", (c) => c.charCodeAt(0)), 8);
    expect(detectFileType(wav)).toBeNull();
  });

  it("finds the PDF header after junk bytes, as some scanners write", () => {
    // Bytes seen before the header in scanned PDFs: a BOM, blank lines, a
    // scanner banner.
    const junk = new TextEncoder().encode(
      "\uFEFF\r\n\r\nDigitalizado por Scanner 3000\r\n" + " ".repeat(900),
    );
    const scanned = new Uint8Array([...junk, ...sampleFiles.pdf]);
    expect(junk.byteLength).toBeGreaterThan(900);
    expect(detectFileType(scanned)).toBe("application/pdf");
  });

  it("finds a header that ends exactly at byte 1024", () => {
    const bytes = new Uint8Array(2000);
    bytes.set(Array.from("%PDF-", (c) => c.charCodeAt(0)), PDF_HEADER_WINDOW - 5);
    expect(detectFileType(bytes)).toBe("application/pdf");
  });

  it("ignores a PDF header past the first 1024 bytes", () => {
    const bytes = new Uint8Array(2000);
    bytes.set(Array.from("%PDF-", (c) => c.charCodeAt(0)), PDF_HEADER_WINDOW - 4);
    expect(detectFileType(bytes)).toBeNull();
  });

  it("keeps a JPEG as JPEG even with %PDF- in its first bytes", () => {
    const jpeg = new Uint8Array([
      ...sampleFiles.jpeg,
      ...Array.from("comentario %PDF-1.7", (c) => c.charCodeAt(0)),
    ]);
    expect(detectFileType(jpeg)).toBe("image/jpeg");
  });

  it("ignores what the name says: text named .pdf is refused", () => {
    expect(detectFileType(new TextEncoder().encode("não sou PDF"))).toBeNull();
  });
});

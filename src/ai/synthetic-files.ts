import { crc32, deflateSync } from "node:zlib";

// Synthetic files made in memory, for `npm run ai:check` and
// `npm run ai:measure` (AGENTS.md, stage 2, steps 11 and 13). No library: a
// tiny PDF writer with the 14 standard fonts, and a grayscale PNG writer with
// a 5x7 pixel font. Nothing here comes from a real person, course or school.

// ---------------------------------------------------------------- PDF

// One line of a page: plain text, or bold (titles).
export type PdfLine = string | { bold: string };

const PDF_FONT_SIZE = 11;
const PDF_LEADING = 16;

// Text in a PDF string: WinAnsiEncoding is Latin-1 for the accents of
// Portuguese (á, ç, õ...). Other characters (the en dash, quotes) are refused,
// so a case never ends up with a character the reader shows as garbage.
function pdfString(text: string): string {
  for (const char of text) {
    if (char.charCodeAt(0) > 0xff) throw new Error(`Caractere fora do Latin-1 no PDF sintético: "${char}".`);
  }
  return `(${text.replace(/[\\()]/g, (char) => `\\${char}`)})`;
}

// A PDF with one page per item of `pages`, A4, each line on its own row from
// the top. Lines are not wrapped: the cases keep them short.
export function textPdf(pages: PdfLine[][]): Uint8Array {
  const objects: string[] = [];
  const add = (object: string) => objects.push(object); // the new length is the object number (1-based)

  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("PAGES"); // filled in below, when the page numbers are known
  const regular = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  const bold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pageNumbers = pages.map((lines) => {
    const rows = lines.map((line, index) => {
      const font = typeof line === "string" ? "/F1" : "/F2";
      const text = typeof line === "string" ? line : line.bold;
      return `${index === 0 ? "" : `0 -${PDF_LEADING} Td `}${font} ${PDF_FONT_SIZE} Tf ${pdfString(text)} Tj`;
    });
    const stream = `BT 56 780 Td\n${rows.join("\n")}\nET`;
    const contents = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    return add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${contents} 0 R ` +
        `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> >>`,
    );
  });
  objects[1] = `<< /Type /Pages /Kids [${pageNumbers.map((n) => `${n} 0 R`).join(" ")}] /Count ${pageNumbers.length} >>`;

  // Latin-1 throughout: one character is one byte, so the offsets of the
  // cross-reference table are the string lengths.
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(body, "latin1"));
}

// ---------------------------------------------------------------- PNG

// An 8-bit grayscale image: `pixels` has width × height values (0 = black).
export function grayPng(width: number, height: number, pixels: Uint8Array): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([length, typed, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits, grayscale
  const rows = Buffer.alloc(height * (width + 1));
  for (let y = 0; y < height; y++) {
    rows[y * (width + 1)] = 0; // filter: none
    rows.set(pixels.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  }
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

// A 5x7 pixel font: capital letters without accents, digits and a few signs,
// enough for a timetable print. Each glyph is 7 rows of 5 columns (# = ink).
const GLYPHS: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["#####", "...#.", "..#..", "...#.", "....#", "#...#", ".###."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": ["..##.", ".#...", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "...#.", ".##.."],
  ":": [".....", ".##..", ".##..", ".....", ".##..", ".##..", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", ".##..", ".##.."],
  "/": [".....", "....#", "...#.", "..#..", ".#...", "#....", "....."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
};

export const GLYPH_WIDTH = 5;
export const GLYPH_HEIGHT = 7;

// A canvas for drawing boxes and text in pixels.
export class GrayCanvas {
  readonly width: number;
  readonly height: number;
  readonly pixels: Uint8Array;

  constructor(width: number, height: number, background = 255) {
    this.width = width;
    this.height = height;
    this.pixels = new Uint8Array(width * height).fill(background);
  }

  fill(x: number, y: number, w: number, h: number, shade: number) {
    for (let row = Math.max(0, y); row < Math.min(this.height, y + h); row++) {
      this.pixels.fill(shade, row * this.width + Math.max(0, x), row * this.width + Math.min(this.width, x + w));
    }
  }

  // Text in capitals, `scale` pixels per font dot, one dot between letters.
  text(x: number, y: number, text: string, scale: number, shade = 0) {
    let left = x;
    for (const char of text.toUpperCase()) {
      const glyph = GLYPHS[char];
      if (glyph === undefined) throw new Error(`Caractere sem glifo na imagem sintética: "${char}".`);
      glyph.forEach((row, dy) => {
        for (let dx = 0; dx < GLYPH_WIDTH; dx++) {
          if (row[dx] === "#") this.fill(left + dx * scale, y + dy * scale, scale, scale, shade);
        }
      });
      left += (GLYPH_WIDTH + 1) * scale;
    }
  }

  png(): Uint8Array {
    return grayPng(this.width, this.height, this.pixels);
  }
}

export const textWidth = (text: string, scale: number) => text.length * (GLYPH_WIDTH + 1) * scale - scale;

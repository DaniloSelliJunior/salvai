// Minimal byte sequences with the right signature for each accepted type.
const enc = (text: string) => Array.from(text, (c) => c.charCodeAt(0));

export const sampleFiles = {
  pdf: new Uint8Array([...enc("%PDF-1.7\n"), ...enc("conteudo")]),
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]),
  png: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
  webp: new Uint8Array([...enc("RIFF"), 0x24, 0x00, 0x00, 0x00, ...enc("WEBPVP8 ")]),
  // A .docx is a ZIP file: starts with "PK".
  docx: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
  // HEIC: "ftypheic" at offset 4.
  heic: new Uint8Array([0x00, 0x00, 0x00, 0x18, ...enc("ftypheic")]),
};

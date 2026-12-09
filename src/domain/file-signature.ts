// Detects the file type from its first bytes ("magic numbers"), never from the
// name or from what the browser claims. A renamed .docx is still refused.

export const acceptedMimeTypes = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;
export type AcceptedMimeType = (typeof acceptedMimeTypes)[number];

const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));

// PDF readers accept the "%PDF-" header anywhere in the first 1024 bytes, and
// some scanners write junk before it.
export const PDF_HEADER_WINDOW = 1024;

function startsWith(bytes: Uint8Array, expected: number[], offset = 0) {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((value, i) => bytes[offset + i] === value);
}

function hasPdfHeader(bytes: Uint8Array) {
  const header = ascii("%PDF-");
  const lastStart = Math.min(bytes.length, PDF_HEADER_WINDOW) - header.length;
  for (let offset = 0; offset <= lastStart; offset++) {
    if (startsWith(bytes, header, offset)) return true;
  }
  return false;
}

export function detectFileType(bytes: Uint8Array): AcceptedMimeType | null {
  // Image signatures must be at byte 0, so they are checked first: a JPEG
  // with "%PDF-" in its metadata is still a JPEG.
  // FF D8 FF: start of a JPEG image
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  // 89 "PNG" CR LF SUB LF
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  // "RIFF" <4 bytes of size> "WEBP"
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) {
    return "image/webp";
  }
  if (hasPdfHeader(bytes)) return "application/pdf";
  return null;
}

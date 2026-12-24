// The original name is only shown on screen, never used as a path. Still,
// keep it printable and bounded.
export const ORIGINAL_NAME_MAX = 255;

export function cleanOriginalName(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
  return Array.from(cleaned).slice(0, ORIGINAL_NAME_MAX).join("") || "arquivo";
}

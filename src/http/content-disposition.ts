// Builds `Content-Disposition: inline` with the original file name.
//
// HTTP headers only carry ASCII, so a name like "Cálculo – lista 1.pdf" goes
// twice (RFC 6266):
// - filename="..."            ASCII approximation, for old clients;
// - filename*=UTF-8''...      the real name, percent-encoded (RFC 8187).
// Browsers that understand filename* use it and show the accents.
export function inlineContentDisposition(fileName: string): string {
  const fallback = fileName
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // "á" -> "a"
    .replace(/[^\x20-\x7e]/g, "_") // anything else non-ASCII
    .replace(/["\\]/g, "_"); // would break the quoted string
  return `inline; filename="${fallback}"; filename*=UTF-8''${encodeRfc8187(fileName)}`;
}

// encodeURIComponent leaves ' ( ) * unencoded, but RFC 8187 does not allow
// them there.
function encodeRfc8187(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

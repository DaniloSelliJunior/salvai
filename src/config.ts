// Settings read from environment variables (see .env.example).

const DEFAULT_MAX_UPLOAD_MB = 20;

// Largest accepted file, in bytes. MAX_UPLOAD_MB can lower it, never raise it
// above the 20 MB the spec allows.
export function maxUploadBytes(): number {
  const raw = process.env.MAX_UPLOAD_MB;
  const mb = raw === undefined || raw === "" ? DEFAULT_MAX_UPLOAD_MB : Number(raw);
  if (!Number.isFinite(mb) || mb <= 0 || mb > DEFAULT_MAX_UPLOAD_MB) {
    throw new Error(
      `MAX_UPLOAD_MB inválido: "${raw}". Use um número maior que 0 e até ${DEFAULT_MAX_UPLOAD_MB}.`,
    );
  }
  return Math.floor(mb * 1024 * 1024);
}

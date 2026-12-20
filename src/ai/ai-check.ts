import { crc32, deflateSync } from "node:zlib";
import { AiError, AiKeyRejectedError, type AiProvider } from "./provider";
import { parseScheduleResponse, requestSchedule } from "./schedule";
import { parseSyllabusResponse, requestSyllabus } from "./syllabus";

// `npm run ai:check` (AGENTS.md, stage 2, step 11): one real call per flow,
// with tiny synthetic files made in memory, to check the key, the model and
// that Gemini accepts our JSON Schema. It prints "OK" or the kind of the
// error with the provider's explanation (AiError.detail, cut and without
// anything that looks like a key; fine here because the files are
// synthetic): never the key, the files or the raw answer of the AI.

// A one-page PDF with a made-up syllabus (no real person, course or school).
export function samplePdf(): Uint8Array {
  const lines = [
    "Plano de ensino - Disciplina Exemplo (documento sintetico)",
    "Avaliacoes:",
    "P1 - 02/10 - peso 40%",
    "P2 - 20/11 - peso 60%",
    "Media final = 0,4 x P1 + 0,6 x P2",
  ];
  const text = lines.map((line, index) => `${index === 0 ? "" : "0 -20 Td "}(${line}) Tj`).join("\n");
  const stream = `BT /F1 12 Tf 50 750 Td\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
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
  return new TextEncoder().encode(body);
}

// A 16x16 light gray PNG: a valid image with nothing personal (and no
// schedule, so the answer is expected to have no slots).
export function samplePng(): Uint8Array {
  const size = 16;
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(typed));
    return Buffer.concat([length, typed, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits, grayscale
  const rows = Buffer.alloc(size * (size + 1), 0xee);
  for (let row = 0; row < size; row++) rows[row * (size + 1)] = 0; // filter: none
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

export type CheckResult =
  | { ok: true }
  | { ok: false; kind: string; httpStatus?: number; keyRejected: boolean; detail?: string };

async function checkOne(call: () => Promise<string>, parse: (text: string) => { ok: boolean; problem?: string }) {
  try {
    const parsed = parse(await call());
    // Only the kind of problem (invalid_json, invalid_shape), never the text.
    return parsed.ok ? ({ ok: true } as const) : { ok: false as const, kind: parsed.problem ?? "invalid_response", keyRejected: false };
  } catch (error) {
    if (error instanceof AiError)
      return {
        ok: false as const,
        kind: error.kind,
        httpStatus: error.httpStatus,
        keyRejected: error instanceof AiKeyRejectedError,
        // The provider's explanation (cut, without the key): fine to print
        // here, because the files are synthetic. The app never shows it.
        detail: error.detail,
      };
    return { ok: false as const, kind: "erro inesperado", keyRejected: false };
  }
}

const describe = (result: CheckResult) => {
  if (result.ok) return "OK (resposta no formato esperado)";
  const what = result.keyRejected
    ? `falhou: a chave não foi aceita pelo Google (HTTP ${result.httpStatus})`
    : `falhou: ${result.kind}${result.httpStatus ? ` (HTTP ${result.httpStatus})` : ""}`;
  return result.detail ? `${what}. Google: ${result.detail}` : what;
};

// Runs both checks and prints the summary. Returns true when both are OK.
export async function runAiCheck(provider: AiProvider, print: (line: string) => void): Promise<boolean> {
  const schedule = await checkOne(
    () => requestSchedule(provider, { file: { bytes: samplePng(), mimeType: "image/png" }, courseNames: ["Disciplina Exemplo"] }),
    parseScheduleResponse,
  );
  print(`Ler horário (imagem sintética): ${describe(schedule)}`);
  const syllabus = await checkOne(
    () => requestSyllabus(provider, { file: { bytes: samplePdf(), mimeType: "application/pdf" } }),
    parseSyllabusResponse,
  );
  print(`Ler plano (PDF sintético): ${describe(syllabus)}`);

  const results = [schedule, syllabus];
  if (results.some((result) => result.ok)) print("Esquema com anyOf + null: aceito pelo Gemini.");
  else if (results.some((result) => !result.ok && result.keyRejected))
    print("Esquema com anyOf + null: não conferido (a chave não foi aceita).");
  else if (results.every((result) => !result.ok && result.httpStatus === 400))
    print("Esquema com anyOf + null: provavelmente recusado (HTTP 400 nos dois fluxos). Veja o passo 11 no AGENTS.md: trocar por nullable.");
  else print("Esquema com anyOf + null: não conferido (o pedido falhou antes; rode de novo mais tarde).");
  return results.every((result) => result.ok);
}

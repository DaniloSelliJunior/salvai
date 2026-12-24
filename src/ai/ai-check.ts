import { AiDailyLimitError, AiError, AiKeyRejectedError, type AiModelAttempt, type AiProvider, describeAttempt } from "./provider";
import { parseScheduleResponse, requestSchedule } from "./schedule";
import { parseSyllabusResponse, requestSyllabus } from "./syllabus";
import { grayPng, textPdf } from "./synthetic-files";

// `npm run ai:check` (docs/especificacao.md, section 11.5): two real calls per
// flow (with our JSON Schema, and a control without it), with tiny synthetic files made in memory, to check the key, the model and
// that Gemini accepts our JSON Schema. It prints "OK" or the kind of the
// error with the provider's explanation (AiError.detail, cut and without
// anything that looks like a key; fine here because the files are
// synthetic): never the key, the files or the raw answer of the AI.

// A one-page PDF with a made-up syllabus (no real person, course or school).
export function samplePdf(): Uint8Array {
  return textPdf([
    [
      "Plano de ensino - Disciplina Exemplo (documento sintetico)",
      "Avaliacoes:",
      "P1 - 02/10 - peso 40%",
      "P2 - 20/11 - peso 60%",
      "Media final = 0,4 x P1 + 0,6 x P2",
    ],
  ]);
}

// A 16x16 light gray PNG: a valid image with nothing personal (and no
// schedule, so the answer is expected to have no slots).
export function samplePng(): Uint8Array {
  return grayPng(16, 16, new Uint8Array(16 * 16).fill(0xee));
}

export type CheckResult =
  | { ok: true }
  | { ok: false; kind: string; httpStatus?: number; keyRejected: boolean; detail?: string };

type OnAttempt = (attempt: AiModelAttempt) => void;

async function checkOne(call: (onAttempt: OnAttempt) => Promise<string>, parse: (text: string) => { ok: boolean; problem?: string }) {
  const attempts: string[] = [];
  const result = await checkCall(() => call((attempt) => attempts.push(describeAttempt(attempt))), parse);
  return { result, attempts };
}

async function checkCall(call: () => Promise<string>, parse: (text: string) => { ok: boolean; problem?: string }) {
  try {
    const parsed = parse(await call());
    // Only the kind of problem (invalid_json, invalid_shape), never the text.
    return parsed.ok ? ({ ok: true } as const) : { ok: false as const, kind: parsed.problem ?? "invalid_response", keyRejected: false };
  } catch (error) {
    if (error instanceof AiError)
      return {
        ok: false as const,
        kind: error instanceof AiDailyLimitError ? "limite diário" : error.kind,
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

// The control call: the same request without the schema, which goes as text
// in the instructions instead. If only the call with the schema is refused,
// the schema is the cause; if both are, it is something else in the request.
const withoutSchema = (provider: AiProvider): AiProvider => ({
  generate: ({ responseSchema, instructions, ...rest }) =>
    provider.generate({
      ...rest,
      instructions: `${instructions}\n\nResponda só com um JSON que siga este JSON Schema:\n${JSON.stringify(responseSchema)}`,
    }),
});

// Which model answered each call, and which were tried before it.
const models = (attempts: string[]) => (attempts.length > 0 ? ` [${attempts.join("; ")}]` : "");

const TRANSIENT = ["rate_limit", "limite diário", "network", "server"];
const OUT_OF_FORMAT = ["invalid_json", "invalid_shape"];
// The provider answered, even if the answer did not pass our Zod check.
const accepted = (result: CheckResult) => result.ok || OUT_OF_FORMAT.includes(result.kind);

function conclusion(schema: CheckResult, control: CheckResult): string {
  if (schema.ok) return "o esquema foi aceito e a resposta veio no formato.";
  if (accepted(schema)) return "o esquema foi aceito, mas a resposta veio fora do formato.";
  if (schema.keyRejected || (!control.ok && control.keyRejected)) return "não conferido (a chave não foi aceita).";
  if (TRANSIENT.includes(schema.kind) || (!control.ok && TRANSIENT.includes(control.kind)))
    return "não conferido (limite, rede ou servidor); rode de novo mais tarde.";
  if (schema.httpStatus !== 400) return "não conferido (o pedido falhou por outro motivo; veja o erro acima).";
  if (accepted(control)) return "o esquema foi recusado (o mesmo pedido sem ele foi aceito).";
  return "o pedido é recusado mesmo sem o esquema: há outra causa (modelo, input, store, response_format).";
}

// Two calls per flow, with and without the schema, and four lines: the size
// of the schema sent, one per call and the conclusion. Returns true when both calls with the schema (what
// the app sends) are OK.
export async function runAiCheck(provider: AiProvider, print: (line: string) => void): Promise<boolean> {
  const image = { bytes: samplePng(), mimeType: "image/png" };
  const pdf = { bytes: samplePdf(), mimeType: "application/pdf" };
  const flows = [
    {
      name: "Ler horário (imagem sintética)",
      call: (p: AiProvider, onAttempt: OnAttempt) =>
        requestSchedule(p, { file: image, courseNames: ["Disciplina Exemplo"], onAttempt }),
      parse: parseScheduleResponse,
    },
    {
      name: "Ler plano (PDF sintético)",
      call: (p: AiProvider, onAttempt: OnAttempt) => requestSyllabus(p, { file: pdf, onAttempt }),
      parse: parseSyllabusResponse,
    },
  ];

  let allOk = true;
  for (const { name, call, parse } of flows) {
    let size = 0;
    const measured: AiProvider = {
      generate: (request) => {
        size = JSON.stringify(request.responseSchema).length;
        return provider.generate(request);
      },
    };
    const { result: schema, attempts: schemaAttempts } = await checkOne((onAttempt) => call(measured, onAttempt), parse);
    print(`${name}, tamanho do esquema: ${size} caracteres`);
    print(`${name}, com esquema: ${describe(schema)}${models(schemaAttempts)}`);
    const { result: control, attempts: controlAttempts } = await checkOne(
      (onAttempt) => call(withoutSchema(provider), onAttempt),
      parse,
    );
    print(`${name}, sem esquema: ${describe(control)}${models(controlAttempts)}`);
    print(`${name}, conclusão: ${conclusion(schema, control)}`);
    allOk &&= schema.ok;
  }
  return allOk;
}

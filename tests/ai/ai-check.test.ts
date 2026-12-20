import { describe, expect, it } from "vitest";
import { runAiCheck, samplePdf, samplePng } from "@/ai/ai-check";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { AiDailyLimitError, AiError, AiKeyRejectedError, type AiProvider } from "@/ai/provider";

const SECRET_ANSWER = "conteúdo-que-nunca-aparece";

async function run(provider: AiProvider) {
  const lines: string[] = [];
  const ok = await runAiCheck(provider, (line) => lines.push(line));
  return { ok, output: lines.join("\n") };
}

describe("npm run ai:check (no network: fake providers)", () => {
  it("makes small, valid synthetic files", () => {
    const pdf = new TextDecoder().decode(samplePdf());
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    const png = samplePng();
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(png.length).toBeLessThan(200);
  });

  const schedule = textReply('{"slots":[]}');
  const syllabus = textReply(
    JSON.stringify({ courseName: SECRET_ANSWER, professor: null, assessments: [], gradingRule: null, absenceLimit: null }),
  );

  it("calls each flow with and without the schema: the size, one line per call and the conclusion", async () => {
    const provider = new FakeAiProvider([schedule, schedule, syllabus, syllabus]);
    const { ok, output } = await run(provider);
    expect(ok).toBe(true);
    const size = (index: number) => JSON.stringify(provider.requests[index].responseSchema).length;
    expect(size(0)).toBeGreaterThan(100);
    expect(output.split("\n")).toEqual([
      `Ler horário (imagem sintética), tamanho do esquema: ${size(0)} caracteres`,
      "Ler horário (imagem sintética), com esquema: OK (resposta no formato esperado)",
      "Ler horário (imagem sintética), sem esquema: OK (resposta no formato esperado)",
      "Ler horário (imagem sintética), conclusão: o esquema foi aceito e a resposta veio no formato.",
      `Ler plano (PDF sintético), tamanho do esquema: ${size(2)} caracteres`,
      "Ler plano (PDF sintético), com esquema: OK (resposta no formato esperado)",
      "Ler plano (PDF sintético), sem esquema: OK (resposta no formato esperado)",
      "Ler plano (PDF sintético), conclusão: o esquema foi aceito e a resposta veio no formato.",
    ]);
    const [withSchema, control] = provider.requests;
    expect(withSchema.responseSchema).toBeDefined();
    expect(control.responseSchema).toBeUndefined();
    expect(control.instructions).toContain(JSON.stringify(withSchema.responseSchema));
    expect(control.file).toEqual(withSchema.file);
  });

  it("says which model answered each call, after the result", async () => {
    const answered = (model: string) => [{ model, outcome: "answered" as const }];
    const provider = new FakeAiProvider([
      { ...schedule, attempts: [{ model: "gemini-3.8-flash", outcome: "overloaded", httpStatus: 503 }, ...answered("gemini-helium")] },
      { ...schedule, attempts: answered("gemini-3.8-flash") },
      { ...syllabus, attempts: answered("gemini-3.8-flash") },
      { type: "error", kind: "permanent", attempts: [{ model: "gemini-3.8-flash", outcome: "failed", httpStatus: 400 }] },
    ]);
    const { output } = await run(provider);
    expect(output).toContain(
      "Ler horário (imagem sintética), com esquema: OK (resposta no formato esperado) [modelo gemini-3.8-flash sobrecarregado (HTTP 503); modelo gemini-helium respondeu]",
    );
    expect(output).toContain("Ler horário (imagem sintética), sem esquema: OK (resposta no formato esperado) [modelo gemini-3.8-flash respondeu]");
    expect(output).toContain("Ler plano (PDF sintético), sem esquema: falhou: permanent [modelo gemini-3.8-flash falhou (HTTP 400)]");
  });

  it("prints only the kind of a bad answer, never its text", async () => {
    const bad = [textReply(SECRET_ANSWER), textReply(`{"x":"${SECRET_ANSWER}"}`)];
    const { ok, output } = await run(new FakeAiProvider([...bad, ...bad]));
    expect(ok).toBe(false);
    expect(output).toContain("falhou: invalid_json");
    expect(output).toContain("falhou: invalid_shape");
    expect(output).toContain("o esquema foi aceito, mas a resposta veio fora do formato");
    expect(output).not.toContain(SECRET_ANSWER);
  });

  const fails = (error: AiError): AiProvider => ({ generate: () => Promise.reject(error) });
  const refusal = new AiError("permanent", "recusado", { httpStatus: 400 });

  it("blames the schema only when the same request passes without it", async () => {
    const onlySchema = await run({
      generate: (request) => (request.responseSchema ? Promise.reject(refusal) : Promise.resolve('{"slots":[]}')),
    });
    expect(onlySchema.ok).toBe(false);
    expect(onlySchema.output).toContain("com esquema: falhou: permanent (HTTP 400)");
    expect(onlySchema.output).toContain("conclusão: o esquema foi recusado");

    const both = await run(fails(refusal));
    expect(both.output).toContain("recusado mesmo sem o esquema");
    expect(both.output).not.toContain("o esquema foi recusado");
  });

  it("concludes nothing about the schema from a rejected key, a passing failure or another status", async () => {
    const rejected = await run(fails(new AiKeyRejectedError(401)));
    expect(rejected.output).toContain("a chave não foi aceita pelo Google (HTTP 401)");
    expect(rejected.output).toContain("não conferido (a chave não foi aceita)");
    const limited = await run(fails(new AiError("rate_limit", "limite", { httpStatus: 429 })));
    expect(limited.output).toContain("não conferido (limite, rede ou servidor)");
    const daily = await run(fails(new AiDailyLimitError(39_851_000, 429)));
    expect(daily.output).toContain("falhou: limite diário (HTTP 429)");
    expect(daily.output).toContain("não conferido (limite, rede ou servidor)");
    const missing = await run(fails(new AiError("permanent", "recusado", { httpStatus: 404 })));
    expect(missing.output).toContain("não conferido (o pedido falhou por outro motivo");

    // Refused with the schema, but the control hit the limit: still unknown.
    const mixed = await run({
      generate: (request) =>
        Promise.reject(request.responseSchema ? refusal : new AiError("rate_limit", "limite", { httpStatus: 429 })),
    });
    expect(mixed.output).toContain("não conferido (limite, rede ou servidor)");
  });

  it("prints the provider's explanation of a refusal (detail), which the app never shows", async () => {
    const detail = '{"error":{"code":"invalid_request","message":"Unknown name \\"nullable\\""}}';
    const { output } = await run({
      generate: () => Promise.reject(new AiError("permanent", "recusado", { httpStatus: 400, detail })),
    });
    expect(output).toContain(`falhou: permanent (HTTP 400). Google: ${detail}`);
  });
});

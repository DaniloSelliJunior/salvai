import { describe, expect, it } from "vitest";
import { runAiCheck, samplePdf, samplePng } from "@/ai/ai-check";
import { FakeAiProvider, textReply } from "@/ai/fake-provider";
import { AiError, AiKeyRejectedError, type AiProvider } from "@/ai/provider";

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

  it("says OK for each flow and that the schema was accepted", async () => {
    const provider = new FakeAiProvider([
      textReply('{"slots":[]}'),
      textReply(
        JSON.stringify({ courseName: SECRET_ANSWER, professor: null, assessments: [], gradingRule: null, absenceLimit: null }),
      ),
    ]);
    const { ok, output } = await run(provider);
    expect(ok).toBe(true);
    expect(output).toContain("Ler horário (imagem sintética): OK");
    expect(output).toContain("Ler plano (PDF sintético): OK");
    expect(output).toContain("anyOf + null: aceito");
    expect(output).not.toContain(SECRET_ANSWER);
  });

  it("prints only the kind of a bad answer, never its text", async () => {
    const { ok, output } = await run(new FakeAiProvider([textReply(SECRET_ANSWER), textReply(`{"x":"${SECRET_ANSWER}"}`)]));
    expect(ok).toBe(false);
    expect(output).toContain("falhou: invalid_json");
    expect(output).toContain("falhou: invalid_shape");
    expect(output).not.toContain(SECRET_ANSWER);
  });

  it("tells a rejected key and a probable schema refusal apart", async () => {
    const rejected = await run({ generate: () => Promise.reject(new AiKeyRejectedError(401)) });
    expect(rejected.output).toContain("a chave não foi aceita pelo Google (HTTP 401)");
    expect(rejected.output).toContain("não conferido (a chave não foi aceita)");

    const refused = await run({
      generate: () => Promise.reject(new AiError("permanent", "recusado", { httpStatus: 400 })),
    });
    expect(refused.output).toContain("falhou: permanent (HTTP 400)");
    expect(refused.output).toContain("provavelmente recusado");
  });

  it("prints the provider's explanation of a refusal (detail), which the app never shows", async () => {
    const detail = '{"error":{"code":"invalid_request","message":"Unknown name \\"nullable\\""}}';
    const { output } = await run({
      generate: () => Promise.reject(new AiError("permanent", "recusado", { httpStatus: 400, detail })),
    });
    expect(output).toContain(`falhou: permanent (HTTP 400). Google: ${detail}`);
  });
});

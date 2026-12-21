import { describe, expect, it } from "vitest";
import { type FakeReply, FakeAiProvider, textReply } from "@/ai/fake-provider";
import { runMeasure } from "@/ai/measure";
import { MEASURE_CASES } from "@/ai/measure-cases";

// Only fake providers: `npm run ai:measure` makes real calls, and it is run by
// the author by hand.

const assessment = (name: string, kind: string | null, dateText: string | null, weightText: string | null, page: number | null) => ({
  name,
  kind,
  dateText,
  weightText,
  page,
});
const plan = (assessments: unknown[], gradingRule: object | null = null, absenceLimit: object | null = null, workloadText: string | null = null) =>
  textReply(JSON.stringify({ courseName: null, professor: null, workloadText, workloadPage: null, assessments, gradingRule, absenceLimit }));

// What a perfect reading of each synthetic file looks like.
const PERFECT = {
  "pesos-aninhados": plan(
    [
      assessment("P1 - Prova 1", "exam", "25/09/2026", "30%", 1),
      assessment("P2 - Prova 2", "exam", "27/11/2026", "30%", 1),
      assessment("Projeto integrador", "assignment", null, "40%", 1),
    ],
    { text: "Média final = 0,3 x P1 + 0,3 x P2 + 0,4 x Projeto", page: 1 },
    { text: "Frequência mínima de 75% das aulas.", page: 2 },
  ),
  "sem-datas": plan(
    [
      assessment("Prova 1 (P1)", "exam", "a definir", "35%", 1),
      assessment("Prova 2 (P2)", "exam", null, "35%", 1),
      assessment("Lista de exercícios (L)", "assignment", null, "30%", 1),
    ],
    { text: "Média final = 0,35 x P1 + 0,35 x P2 + 0,3 x L", page: 1 },
  ),
  "carga-horaria": plan(
    [assessment("P1", "exam", "16/10/2026", "40%", 2), assessment("P2", "exam", "11/12/2026", "60%", 2)],
    { text: "Média final = 0,4 x P1 + 0,6 x P2.", page: 2 },
    { text: "A frequência mínima é de 75% da carga horária. O estudante que faltar a mais de 15 horas...", page: 1 },
    "60 horas",
  ),
  "horario-semanal": textReply(
    JSON.stringify({
      slots: [
        { courseName: "Cálculo I", weekday: 1, startTime: "08:00", endTime: "10:00", location: "Sala 12", professor: null, page: null },
        { courseName: "Cálculo I", weekday: 3, startTime: "8h", endTime: "10h", location: "SALA 12", professor: null, page: null },
        { courseName: "Algoritmos e Programação", weekday: 1, startTime: "10:00", endTime: "12:00", location: "LAB 3", professor: null, page: null },
        { courseName: "ALGORITMOS E PROGRAMACAO", weekday: 4, startTime: "10:00", endTime: "12:00", location: "Lab 3", professor: null, page: null },
        { courseName: "FISICA EXPERIMENTAL", weekday: 2, startTime: "14:00", endTime: "17:20", location: "LAB 5", professor: null, page: null },
      ],
    }),
  ),
};

async function run(replies: FakeReply[], options: { only?: string } = {}) {
  const provider = new FakeAiProvider(replies);
  const lines: string[] = [];
  let clock = 0;
  const results = await runMeasure(provider, (line) => lines.push(line), { ...options, now: () => (clock += 1500) });
  return { provider, results, output: lines.join("\n") };
}

describe("npm run ai:measure (fake providers only)", () => {
  it("scores a perfect reading of every file as all right, with the time", async () => {
    const { results, output, provider } = await run(MEASURE_CASES.map((testCase) => PERFECT[testCase.id as keyof typeof PERFECT]));
    expect(results.map((result) => result.failure)).toEqual([null, null, null, null]);
    for (const result of results) {
      expect(result.checks.filter((check) => !check.ok)).toEqual([]);
      expect(result.checks.length).toBeGreaterThan(3);
    }
    const total = results.flatMap((result) => result.checks).length;
    expect(output).toContain(`conferências certas: ${total} de ${total}`);
    expect(output).toContain("tempo: 1,5 s");
    expect(output).toContain("certo   carga horária: 60 h");
    expect(output).toContain("carga horária: 3 de 3");
    expect(output).toContain("(só informação) limite em horas (15 horas) junto do limite: sim");
    // The same requests as the app: the PDF or the image, and the course names.
    expect(provider.requests.map((request) => request.file!.mimeType)).toEqual([
      "application/pdf",
      "application/pdf",
      "application/pdf",
      "image/png",
    ]);
    expect(provider.requests[3].instructions).toContain('["Cálculo I","Algoritmos e Programação"]');
    expect(provider.requests.every((request) => request.responseSchema !== undefined)).toBe(true);
  });

  it("counts the sprints read as assessments of their own as errors", async () => {
    const { results, output } = await run(
      [
        plan([
          assessment("P1", "exam", "25/09/2026", "30%", 1),
          assessment("P2", "exam", "27/11/2026", "30%", 1),
          assessment("Projeto integrador", "assignment", "04/12", "40%", 1),
          assessment("Sprint 1", "assignment", "28/08", "10%", 1),
          assessment("Sprint 2 do projeto", "assignment", "02/10", "20%", 1),
        ]),
      ],
      { only: "pesos-aninhados" },
    );
    const wrong = results[0].checks.filter((check) => !check.ok);
    expect(wrong.map((check) => check.category)).toEqual(["item solto", "item solto", "texto copiado"]);
    expect(output).toContain('ERRADO  "Sprint 1" virou uma avaliação solta (as sprints pesam dentro do projeto)');
    expect(output).toContain("certo   Projeto integrador: data 04/12/2026"); // the last delivery is accepted
    expect(output).toContain("item solto: 2");
  });

  it("flags a date the plan does not have, and a wrong weight and page", async () => {
    const { results, output } = await run(
      [
        plan([
          assessment("P1", "exam", "03/08/2026", "35%", 1),
          assessment("P2", "exam", null, "0,3", 2),
          assessment("Lista de exercícios", "assignment", null, "30%", 1),
          assessment("Prova final", "exam", null, null, 1),
        ]),
      ],
      { only: "sem-datas" },
    );
    expect(output).toContain('ERRADO  P1: data inventada (03/08/2026, lida como "03/08/2026"); o plano não traz data');
    expect(output).toContain('ERRADO  P2: peso 30% (lido como "0,3"), esperado 35%');
    expect(output).toContain("ERRADO  P2: página 2, esperada 1");
    expect(output).toContain('ERRADO  "Prova final" lido a mais (não está no gabarito)');
    expect(output).toContain("sem data no plano: 2 de 3");
    expect(results[0].checks.some((check) => check.text === "regra de média: não foi copiada")).toBe(true);
  });

  it("flags a workload taken from another number, not read, or invented", async () => {
    const wrong = async (only: "carga-horaria" | "sem-datas", workloadText: string | null) =>
      (await run([plan([], null, null, workloadText)], { only })).output;
    expect(await wrong("carga-horaria", "4 horas")).toContain('ERRADO  carga horária: 4 h (lida como "4 horas"), esperada 60 h');
    expect(await wrong("carga-horaria", null)).toContain("ERRADO  carga horária: vazia (não lida), esperada 60 h");
    expect(await wrong("sem-datas", "72 h")).toContain('ERRADO  carga horária: 72 h (lida como "72 h"), esperada vazia');
  });

  it("checks each slot of the timetable: missing, extra, end, place and the course link", async () => {
    const { output } = await run(
      [
        textReply(
          JSON.stringify({
            slots: [
              { courseName: "Cálculo 1", weekday: 1, startTime: "08:00", endTime: "10:00", location: "Sala 12", professor: null, page: null },
              { courseName: "CALCULO I", weekday: 3, startTime: "08:00", endTime: "10:00", location: "Sala 12", professor: null, page: null },
              { courseName: "Algoritmos e Programação", weekday: 1, startTime: "10:00", endTime: "11:00", location: null, professor: null, page: null },
              { courseName: "Física Experimental", weekday: 2, startTime: "14:00", endTime: "17:20", location: "Lab 5", professor: null, page: null },
            ],
          }),
        ),
      ],
      { only: "horario-semanal" },
    );
    expect(output).toContain("ERRADO  CALCULO I, segunda 08:00: não foi lido");
    expect(output).toContain('ERRADO  "Cálculo 1", segunda 08:00: lido a mais (não está no gabarito)');
    expect(output).toContain("ERRADO  ALGORITMOS E PROGRAMACAO, segunda 10:00: fim 11:00, esperado 12:00");
    expect(output).toContain('ERRADO  ALGORITMOS E PROGRAMACAO, segunda 10:00: local "", esperado LAB 3');
    expect(output).toContain("ERRADO  ALGORITMOS E PROGRAMACAO, quinta 10:00: não foi lido");
    expect(output).toContain("certo   FISICA EXPERIMENTAL, terça 14:00: proposta como disciplina nova");
    expect(output).toContain("certo   CALCULO I, quarta 08:00: ligada à disciplina que o semestre já tem");
  });

  it("reports a failed call or an answer out of format and goes on to the next file", async () => {
    const provider = new FakeAiProvider([
      { type: "error", kind: "rate_limit" },
      textReply("não é JSON"),
      PERFECT["carga-horaria"],
      PERFECT["horario-semanal"],
    ]);
    const lines: string[] = [];
    const results = await runMeasure(provider, (line) => lines.push(line));
    const output = lines.join("\n");
    expect(output).toContain("FALHOU: a chamada falhou: rate_limit");
    expect(output).toContain("FALHOU: A resposta da IA não é um JSON válido.");
    expect(output).toContain("arquivos que falharam: pesos-aninhados, sem-datas");
    expect(results.filter((result) => result.failure === null)).toHaveLength(2);
  });

  it("stops when the quota of the day is over, without listing the rest as failed", async () => {
    const provider = new FakeAiProvider([PERFECT["pesos-aninhados"], { type: "daily_limit", retryAfterMs: 39_851_000 }]);
    const lines: string[] = [];
    const results = await runMeasure(provider, (line) => lines.push(line));
    const output = lines.join("\n");
    expect(provider.requests).toHaveLength(2);
    expect(results.map((result) => result.id)).toEqual(["pesos-aninhados"]);
    expect(output).toContain("Parado: O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 12 h).");
    expect(output).toContain("Não rodaram (nada foi medido neles): sem-datas, carga-horaria, horario-semanal.");
    expect(output).not.toContain("FALHOU");
    expect(output).not.toContain("arquivos que falharam");
  });

  it("says which model answered each file, and which were tried before it", async () => {
    const { output } = await run(
      [
        {
          ...PERFECT["sem-datas"],
          attempts: [
            { model: "gemini-3.8-flash", outcome: "overloaded", httpStatus: 503 },
            { model: "gemini-helium", outcome: "answered" },
          ],
        },
      ],
      { only: "sem-datas" },
    );
    const lines = output.split("\n");
    const title = lines.findIndex((line) => line.includes("[sem-datas]"));
    expect(lines.slice(title + 1, title + 4)).toEqual([
      "  modelo gemini-3.8-flash sobrecarregado (HTTP 503)",
      "  modelo gemini-helium respondeu",
      "  tempo: 1,5 s",
    ]);
  });

  it("also lists the models tried before stopping at the daily limit", async () => {
    const provider = new FakeAiProvider([
      {
        type: "daily_limit",
        retryAfterMs: 3_600_000,
        attempts: [
          { model: "gemini-3.8-flash", outcome: "skipped_daily_limit" },
          { model: "gemini-helium", outcome: "daily_limit", httpStatus: 429 },
        ],
      },
    ]);
    const lines: string[] = [];
    await runMeasure(provider, (line) => lines.push(line), { only: "sem-datas" });
    const output = lines.join("\n");
    expect(output).toContain("  modelo gemini-3.8-flash pulado (limite diário)\n  modelo gemini-helium bateu o limite diário");
    expect(output).toContain("Parado: O limite diário da IA acabou. Tente de novo mais tarde (em cerca de 1 h).");
  });

  it("runs only the case asked for, and lists the cases for an unknown name", async () => {
    const { provider } = await run([PERFECT["sem-datas"]], { only: "sem-datas" });
    expect(provider.requests).toHaveLength(1);
    const unknown = await run([], { only: "nao-existe" });
    expect(unknown.output).toBe(
      'Nenhum caso com o nome "nao-existe". Casos: pesos-aninhados, sem-datas, carga-horaria, horario-semanal.',
    );
    expect(unknown.provider.requests).toHaveLength(0);
  });
});

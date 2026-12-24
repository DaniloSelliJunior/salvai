import { listedAssessments } from "./grading-rule";
import type { AiProvider, AiRequest } from "./provider";
import { AiError } from "./provider";

// Provider for MANUAL tests on the author's computer (AI_PROVIDER=fake in
// .env; docs/especificacao.md, section 11.1). It never calls a network: it answers
// "Ler horário", "Ler plano" and "Propor regra com IA" with a fixed, synthetic reading that has good
// items and items with [!], so the review screen can be tried without a real
// AI. Automated tests use FakeAiProvider (fake-provider.ts), which is scripted.
//
// - The plan: two exams with dates a few weeks from today (dd/mm, as a plan
//   writes them), an assignment without date and with "peso 3", and an exam
//   dated years ahead (outside the term).
// - The schedule: two slots of a course the term already has (the first name
//   in the instructions; "Cálculo I" when the term has none), one of them in
//   conflict with a third slot, and a new course with a slot without weekday.
//
// Dates use today, so a term that contains today shows the dates inside it.

const DEMO_DELAY_MS = 1500; // long enough to see "Lendo" in the list

const ddmm = (date: Date) =>
  `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}`;

function daysFromToday(today: Date, days: number) {
  const date = new Date(today);
  date.setDate(date.getDate() + days);
  return date;
}

// The course names the schedule instructions carry (scheduleInstructions()):
// a JSON list after "Disciplinas já cadastradas neste semestre: ".
export function knownCourseNames(instructions: string): string[] {
  const match = /Disciplinas já cadastradas neste semestre: (\[[^\n]*?\])\. Se uma disciplina/.exec(instructions);
  if (!match) return [];
  try {
    const list: unknown = JSON.parse(match[1]);
    return Array.isArray(list) ? list.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
}

const DEMO_RULE_TEXT =
  "Média final = 0,3 × P1 + 0,3 × P2 + 0,4 × Trabalho. A prova substitutiva entra no lugar da menor nota de prova. Aprovado com média 6,0.";

// The rule of the demo plan, as the model would copy it. `names`: the
// assessments it was told about (or gave in the same answer, in "Ler plano");
// each part says which of them enters it. Null: none, only the text.
function demoRule(names: readonly string[] | null) {
  const known = (name: string) => names?.includes(name) ?? false;
  const component = (name: string, weightText: string, assessment = name) => ({
    name,
    weightText,
    minimumText: null,
    aggregationText: null,
    dropLowestText: null,
    items: known(assessment) ? [{ name: assessment, weightText: null }] : [],
  });
  return {
    scaleText: null,
    passingText: "6,0",
    components: [component("P1", "0,3"), component("P2", "0,3"), component("Trabalho", "0,4", "Trabalho em grupo")],
    substitute: {
      assessmentName: known("Prova substitutiva") ? "Prova substitutiva" : null,
      requiresDocument: null,
      appliesTo: "lowest",
      componentNames: ["P1", "P2"],
    },
    recovery: null,
    unsupportedReason: null,
    notes: "O texto não diz a escala das notas.",
  };
}

export function demoSyllabusReply(today: Date): string {
  const page = 2;
  return JSON.stringify({
    courseName: null,
    professor: "Profa. Demonstração",
    workloadText: "60 h",
    workloadPage: 1,
    assessments: [
      { name: "P1", kind: "exam", dateText: ddmm(daysFromToday(today, 14)), weightText: "30%", page },
      { name: "P2", kind: "exam", dateText: ddmm(daysFromToday(today, 42)), weightText: "30%", page },
      { name: "Trabalho em grupo", kind: "assignment", dateText: null, weightText: "peso 3", page: 3 },
      {
        name: "Prova substitutiva",
        kind: "exam",
        dateText: `${ddmm(today)}/${today.getFullYear() + 5}`,
        weightText: null,
        page: 3,
      },
    ],
    gradingRule: { text: DEMO_RULE_TEXT, page: 1 },
    rule: demoRule(["P1", "P2", "Trabalho em grupo", "Prova substitutiva"]),
    contradictions: ["A página 1 fala em um trabalho, e o cronograma da página 3 traz dois."],
    absenceLimit: { text: "Reprovado com mais de 25% de faltas.", page: 1 },
  });
}

// "Propor regra com IA", from the text above.
export const demoGradingRuleReply = (names: readonly string[] | null = null): string => JSON.stringify(demoRule(names));

export function demoScheduleReply(courseNames: string[], isPdf: boolean): string {
  const known = courseNames[0] ?? "Cálculo I";
  const page = isPdf ? 1 : null;
  const slot = (fields: Record<string, unknown>) => ({
    courseName: known,
    weekday: 1,
    startTime: "08:00",
    endTime: "10:00",
    location: "Sala 12",
    professor: null,
    page,
    ...fields,
  });
  return JSON.stringify({
    slots: [
      slot({}),
      slot({ weekday: 3 }),
      // Crosses the Wednesday slot above: a conflict between two items.
      slot({ weekday: 3, startTime: "09:00", endTime: "11:00", location: "Sala 14" }),
      slot({
        courseName: "Física Experimental",
        weekday: 2,
        startTime: "14:00",
        endTime: "16:00",
        location: "Lab 3",
        professor: "Prof. Demonstração",
      }),
      // No weekday: [!] that blocks until corrected.
      slot({ courseName: "Física Experimental", weekday: null, startTime: "16:00", endTime: "18:00", location: "Lab 3" }),
    ],
  });
}

export class DemoAiProvider implements AiProvider {
  constructor(
    private readonly today: () => Date = () => new Date(),
    private readonly delayMs = DEMO_DELAY_MS,
  ) {}

  async generate(request: AiRequest): Promise<string> {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, this.delayMs);
      request.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new AiError("network", "Leitura de demonstração cancelada."));
      });
    });
    const properties = (request.responseSchema?.properties ?? {}) as Record<string, unknown>;
    if ("slots" in properties)
      return demoScheduleReply(knownCourseNames(request.instructions), request.file?.mimeType === "application/pdf");
    if ("components" in properties) return demoGradingRuleReply(listedAssessments(request.text ?? ""));
    return demoSyllabusReply(this.today());
  }
}

import type { AttendanceSummary } from "../attendance";
import { type GradeResult, type GradeStatus, gradeText } from "./compute-grades";
import type { GradingRule } from "./rule";

// What the screens write for each situation. Always complete words: a color
// or an icon may go along, never replace them (docs/especificacao.md, section 16).

export const GRADE_STATUS_LABELS: Record<GradeStatus, string> = {
  in_progress: "Em andamento",
  at_risk: "Em risco",
  passed: "Aprovado",
  failed: "Reprovado por nota",
  failed_minimum: "Reprovado por nota mínima",
  failed_attendance: "Reprovado por falta",
};

export type AttendanceSituation = Extract<AttendanceSummary, { known: true }>["situation"];

export const ATTENDANCE_LABELS: Record<AttendanceSituation, string> = {
  ok: "Dentro do limite",
  at_limit: "No limite",
  exceeded: "Estourou o limite",
};

// "Na P2", "No Projeto", "Nas APs". A name of unknown gender gets "Em",
// which is right for any.
const FEMININE = /^(p\d*|ap\d*|provas?|aps|avaliaç(ão|ões)|atividades?|listas?|sprints?|tarefas?|apresentaç(ão|ões)|entregas?)$/;
const MASCULINE = /^(projetos?|trabalhos?|seminários?|relatórios?|exercícios?|testes?|laboratórios?|artigos?)$/;

function inComponent(name: string): string {
  const first = name.trim().toLowerCase().split(/\s+/)[0];
  const plural = first.endsWith("s") ? "s" : "";
  if (FEMININE.test(first)) return `Na${plural} ${name}`;
  if (MASCULINE.test(first)) return `No${plural} ${name}`;
  return `Em ${name}`;
}

// Why the course is in this situation, in full sentences: the reasons of
// computeGrades() and then the minimums still to reach. Empty when there is
// nothing to explain.
export function gradeExplanation(rule: GradingRule, result: Pick<GradeResult, "reasons" | "pendingMinimums">): string {
  const names = new Map(rule.components.map((component) => [component.id, component.name]));
  return [
    ...result.reasons.map((reason) => reason.message),
    ...result.pendingMinimums.map(
      ({ componentId, minimum }) =>
        `${inComponent(names.get(componentId) ?? componentId)} você precisa de pelo menos ${gradeText(minimum)}.`,
    ),
  ].join(" ");
}

import { ClipboardCheck } from "lucide-react";
import { GradesSummary } from "@/components/grades/grades-summary";
import { GradesTable } from "@/components/grades/grades-table";
import { RuleSource } from "@/components/grades/rule-source";
import { EmptyState } from "@/components/layout/empty-state";
import { SectionTitle } from "@/components/layout/page-header";
import type { AttendanceInput } from "@/domain/grading/compute-grades";
import { type ViewAssessment, buildGradesView } from "@/domain/grading/grades-view";
import type { GradingRule } from "@/domain/grading/rule";

// The content of the "Notas" screen of a course (AGENTS.md, section 7.6).
export function CourseGrades({
  courseHref,
  assessments,
  rule,
  isDefaultRule,
  savedRuleInvalid,
  planRule,
  attendance,
}: {
  courseHref: string;
  assessments: ViewAssessment[];
  rule: GradingRule | null;
  isDefaultRule: boolean;
  savedRuleInvalid: boolean;
  planRule: { text: string; page: number | null; materialId: string } | null;
  attendance: AttendanceInput;
}) {
  if (assessments.length === 0)
    return (
      <EmptyState
        compact
        title="Nenhuma avaliação cadastrada"
        description="As notas entram nas provas e trabalhos da disciplina. Cadastre a primeira ou envie o plano de ensino."
        action={{ href: `${courseHref}#avaliacoes`, label: "Adicionar avaliação" }}
      />
    );

  const view = buildGradesView(rule, assessments, isDefaultRule, attendance);
  return (
    <>
      <GradesSummary summary={view.summary} />
      <section className="grid gap-4">
        <SectionTitle icon={<ClipboardCheck />} description="A nota é salva ao sair do campo.">
          Avaliações
        </SectionTitle>
        <GradesTable groups={view.groups} />
        <RuleSource isDefaultRule={isDefaultRule} savedRuleInvalid={savedRuleInvalid} planRule={planRule} />
      </section>
    </>
  );
}

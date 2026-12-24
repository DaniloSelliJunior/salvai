import { ClipboardCheck } from "lucide-react";
import { createAssessmentAction } from "@/actions/calendar";
import { AssessmentDialog } from "@/components/calendar/assessment-dialog";
import { AssessmentActions } from "@/components/grades/assessment-actions";
import { GradeSimulation } from "@/components/grades/grade-simulation";
import { GradesTable } from "@/components/grades/grades-table";
import { type PlanRuleText, RuleSource } from "@/components/grades/rule-source";
import { EmptyState } from "@/components/layout/empty-state";
import { SectionTitle } from "@/components/layout/page-header";
import type { AttendanceInput } from "@/domain/grading/compute-grades";
import { type ViewAssessment, buildGradesView, inSavedRule } from "@/domain/grading/grades-view";
import type { GradingRule } from "@/domain/grading/rule";
import { formatPercent } from "@/lib/format";

// "Os pesos somam 70%." Neutral text: a sum other than 100% is information,
// not an error (the plan may still be missing an assessment).
export function weightSummary(assessments: readonly { weight: number | null }[]): string | undefined {
  const weights = assessments.flatMap((a) => (a.weight === null ? [] : [a.weight]));
  if (weights.length === 0) return undefined;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return `Os pesos somam ${formatPercent(Math.round(total * 1000) / 1000)}.`;
}

// The content of the "Notas" screen of a course (docs/especificacao.md, section 7.6).
export function CourseGrades({
  courseId,
  gradesHref,
  term,
  assessments,
  rule,
  isDefaultRule,
  savedRuleInvalid,
  planRule,
  attendance,
}: {
  courseId: string;
  gradesHref: string;
  term: { startDate: string; endDate: string };
  assessments: ViewAssessment[];
  rule: GradingRule | null;
  isDefaultRule: boolean;
  savedRuleInvalid: boolean;
  planRule: PlanRuleText | null;
  attendance: AttendanceInput;
}) {
  const add = <AssessmentDialog action={createAssessmentAction.bind(null, courseId)} term={term} />;
  if (assessments.length === 0)
    return (
      <EmptyState
        compact
        title="Nenhuma avaliação cadastrada"
        description="As notas entram nas provas e trabalhos da disciplina. Cadastre a primeira ou envie o plano de ensino."
        button={add}
      />
    );

  const byId = new Map(assessments.map((assessment) => [assessment.id, assessment]));
  // The weights in use: with a saved rule, the ones of its components.
  const weighed = rule && !isDefaultRule ? rule.components : assessments;
  const weightsText = weightSummary(weighed);
  const source = { isDefaultRule, savedRuleInvalid, planRule };
  const view = buildGradesView(rule, assessments, isDefaultRule, attendance);
  return (
    <GradeSimulation
      summary={view.summary}
      rule={rule}
      assessments={assessments}
      isDefaultRule={isDefaultRule}
      attendance={attendance}
      weightsText={weightsText}
      ruleSource={<RuleSource {...source} />}
    >
      <section id="avaliacoes" className="grid scroll-mt-6 gap-4">
        <SectionTitle
          icon={<ClipboardCheck />}
          description={["A nota é salva ao sair do campo.", weightsText].filter(Boolean).join(" ")}
          action={add}
        >
          Avaliações
        </SectionTitle>
        <GradesTable
          groups={view.groups}
          actions={(id) => {
            const assessment = byId.get(id)!;
            return (
              <AssessmentActions
                courseId={courseId}
                term={term}
                assessment={assessment}
                inSavedRule={inSavedRule(rule, isDefaultRule, assessment)}
              />
            );
          }}
        />
        <RuleSource {...source} editHref={`${gradesHref}/rule`} />
      </section>
    </GradeSimulation>
  );
}

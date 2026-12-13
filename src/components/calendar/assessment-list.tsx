import { ClipboardList, NotebookPen } from "lucide-react";
import { deleteAssessmentAction } from "@/actions/calendar";
import { DeleteButton } from "@/components/forms/delete-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ItemList, ItemRow } from "@/components/layout/item-list";
import type { AssessmentRow } from "@/db/calendar";
import { formatIsoDateWithWeekday, formatPercent } from "@/lib/format";

const KIND_LABEL: Record<string, string> = { exam: "Prova", assignment: "Trabalho" };

export function AssessmentList({ courseId, assessments }: { courseId: string; assessments: AssessmentRow[] }) {
  if (assessments.length === 0) {
    return (
      <EmptyState
        compact
        title="Nenhuma avaliação cadastrada"
        description='Use "Adicionar avaliação" para as provas e trabalhos do plano de ensino.'
      />
    );
  }
  return (
    <ItemList label="Avaliações da disciplina">
      {assessments.map((assessment) => (
        <ItemRow
          key={assessment.id}
          icon={assessment.kind === "assignment" ? <NotebookPen /> : <ClipboardList />}
          title={assessment.name}
          details={[
            assessment.kind && KIND_LABEL[assessment.kind],
            assessment.date ? formatIsoDateWithWeekday(assessment.date) : "sem data",
            assessment.weight === null ? "sem peso" : `peso ${formatPercent(assessment.weight)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
          action={
            <DeleteButton
              action={deleteAssessmentAction.bind(null, courseId, assessment.id)}
              what="avaliação"
              description={`"${assessment.name}" sai da disciplina${assessment.date ? " e do calendário" : ""}.`}
            />
          }
        />
      ))}
    </ItemList>
  );
}

// "Os pesos somam 70%." Neutral text: a sum other than 100% is information,
// not an error (the plan may still be missing an assessment).
export function weightSummary(assessments: AssessmentRow[]): string | undefined {
  const weights = assessments.flatMap((a) => (a.weight === null ? [] : [a.weight]));
  if (weights.length === 0) return undefined;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return `Os pesos somam ${formatPercent(Math.round(total * 1000) / 1000)}.`;
}

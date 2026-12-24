import { deleteAssessmentAction, updateAssessmentAction } from "@/actions/calendar";
import { AssessmentDialog } from "@/components/calendar/assessment-dialog";
import { DeleteButton } from "@/components/forms/delete-button";
import { RowActions } from "@/components/layout/item-list";
import { gradeText } from "@/domain/grading/compute-grades";
import type { ViewAssessment } from "@/domain/grading/grades-view";

// Pencil and trash of an assessment, at the end of its row in "Notas".
export function AssessmentActions({
  courseId,
  term,
  assessment,
  inSavedRule,
}: {
  courseId: string;
  term: { startDate: string; endDate: string };
  assessment: ViewAssessment;
  inSavedRule: boolean;
}) {
  const { id, name, kind, date, weight, grade } = assessment;
  return (
    <RowActions>
      <AssessmentDialog
        action={updateAssessmentAction.bind(null, courseId, id)}
        term={term}
        assessment={{ name, kind, date, weight }}
      />
      <DeleteButton
        action={deleteAssessmentAction.bind(null, courseId, id)}
        what="avaliação"
        name={name}
        description={`"${name}" sai da disciplina${date ? " e do calendário" : ""}.${inSavedRule ? " A regra ficará sem esta parte." : ""}`}
        // Also the one kept behind "Prova perdida".
        warning={grade === null ? undefined : `A nota ${gradeText(grade)} também será apagada.`}
        destructive
      />
    </RowActions>
  );
}

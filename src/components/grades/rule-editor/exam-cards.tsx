"use client";

import { LifeBuoy, Repeat2, TriangleAlert } from "lucide-react";
import { FieldError } from "@/components/forms/field";
import {
  ChoiceGroup,
  EditorCard,
  EditorField,
  ExamSelect,
  FlagText,
  FlagTitle,
  GROUP_LABEL,
  Switch,
  SwitchRow,
  flagBox,
} from "@/components/grades/rule-editor/fields";
import { NOTICE } from "@/components/grades/rule-source";
import {
  type EditorAssessment,
  type EditorErrors,
  type EditorState,
  attendanceIsStale,
  editorLeaves,
  outsideAssessments,
} from "@/domain/grading/rule-editor";
import type { ProposalFlags } from "@/domain/grading/rule-proposal";
import { formatPercent } from "@/lib/format";

type CardProps = {
  state: EditorState;
  assessments: readonly EditorAssessment[];
  errors: EditorErrors;
  flags: ProposalFlags;
};

const MODES = [
  { value: "replaces_missed", text: "Prova que faltei" },
  { value: "replaces_lowest", text: "Menor nota" },
  { value: "replaces_missed_or_lowest", text: "As duas: a que faltei, senão a menor" },
] as const;

// Exams nobody uses in this editor, plus the one already chosen here, even
// if it no longer fits (the error says why).
const examOptions = (state: EditorState, assessments: readonly EditorAssessment[], current: string | null) => {
  const free = new Set(outsideAssessments(state, assessments).map((assessment) => assessment.id));
  return assessments.filter((a) => a.id === current || (a.kind === "exam" && free.has(a.id)));
};

export function SubstituteCard({
  state,
  assessments,
  errors,
  flags,
  onChange,
}: CardProps & { onChange: (values: Partial<EditorState["substitute"]>) => void }) {
  const { substitute } = state;
  const leaves = editorLeaves(state);
  return (
    <EditorCard
      title="Prova substitutiva"
      icon={<Repeat2 />}
      description="Uma prova extra que o plano permite."
      side={<Switch label="A disciplina tem prova substitutiva" checked={substitute.on} onChange={(on) => onChange({ on })} />}
    >
      {substitute.on && (
        <>
          {substitute.replacedLower && (
            <p className={NOTICE}>
              <TriangleAlert aria-hidden />
              <span className="min-w-0">
                Esta regra troca a nota mesmo quando a da substitutiva é menor. Salvar pelo editor passa a trocar só quando for
                maior.
              </span>
            </p>
          )}
          <ExamSelect
            label="Qual avaliação cadastrada é a substitutiva?"
            value={substitute.assessmentId}
            exams={examOptions(state, assessments, substitute.assessmentId)}
            onChange={(assessmentId) => onChange({ assessmentId })}
            error={errors["substitute.assessment"]}
            flag={flags["substitute.assessment"]}
          />
          <div className="grid gap-2">
            <ChoiceGroup
              label="Ela vale no lugar de:"
              options={MODES}
              chosen={substitute.mode ? [substitute.mode] : []}
              onChoose={(mode) => onChange({ mode })}
              error={errors["substitute.mode"]}
              flag={flags["substitute.mode"]}
              className="grid sm:max-w-md"
            />
            {/* Right below the third option, the one it explains. */}
            <p className="text-sm text-muted-foreground">
              Se você faltou em alguma prova, ela entra no lugar dessa. Se não faltou em nenhuma, entra no lugar da menor nota.
            </p>
          </div>
          <ChoiceGroup
            label="Vale para os componentes:"
            options={leaves.map((leaf) => ({ value: leaf.id, text: leaf.name.trim() || "sem nome" }))}
            chosen={substitute.leafIds}
            onChoose={(id) =>
              onChange({
                leafIds: substitute.leafIds.includes(id)
                  ? substitute.leafIds.filter((other) => other !== id)
                  : [...substitute.leafIds, id],
              })
            }
            error={errors["substitute.leaves"]}
            flag={flags["substitute.leaves"]}
          />
          <SwitchRow
            label="Exige documento (atestado)"
            checked={substitute.requiresDocument}
            onChange={(requiresDocument) => onChange({ requiresDocument })}
            flag={flags["substitute.document"]}
          />
          <p className="text-sm text-muted-foreground">
            A substitutiva só troca a nota se for maior. Se for igual ou menor, vale a que já estava.
          </p>
        </>
      )}
    </EditorCard>
  );
}

export function RecoveryCard({
  state,
  assessments,
  errors,
  flags,
  minimumAttendance,
  onChange,
}: CardProps & {
  minimumAttendance: number | null;
  onChange: (values: Partial<EditorState["complementary"]>) => void;
}) {
  const { complementary } = state;
  const rangeError = errors["complementary.range"];
  const rangeFlag = flags["complementary.range"];
  const attendanceFlag = flags["complementary.attendance"];
  const attendanceError = errors["complementary.attendance"];
  return (
    <EditorCard
      title="Recuperação"
      icon={<LifeBuoy />}
      description="Uma chance extra para quem ficou perto de passar."
      side={<Switch label="A disciplina tem recuperação" checked={complementary.on} onChange={(on) => onChange({ on })} />}
    >
      {complementary.on && (
        <>
          <ExamSelect
            label="Qual avaliação cadastrada é a recuperação?"
            value={complementary.assessmentId}
            exams={examOptions(state, assessments, complementary.assessmentId)}
            onChange={(assessmentId) => onChange({ assessmentId })}
            error={errors["complementary.assessment"]}
            flag={flags["complementary.assessment"]}
          />
          <div className={flagBox(rangeFlag, "grid gap-2")}>
            <FlagTitle flag={rangeFlag}>
              <p className={GROUP_LABEL}>Vale se a média ficar entre</p>
            </FlagTitle>
            <FlagText id="range-flag" flag={rangeFlag} />
            <div
              role="group"
              aria-label="Vale se a média ficar entre"
              aria-describedby={rangeFlag ? "range-flag" : undefined}
              className="grid max-w-xs grid-cols-2 gap-4">
              <EditorField
                label="De"
                inputMode="decimal"
                value={complementary.from}
                onChange={(from) => onChange({ from })}
                aria-invalid={rangeError ? true : undefined}
                aria-describedby={rangeError ? "range-error" : undefined}
              />
              <EditorField
                label="Até"
                inputMode="decimal"
                value={complementary.to}
                onChange={(to) => onChange({ to })}
                aria-invalid={rangeError ? true : undefined}
                aria-describedby={rangeError ? "range-error" : undefined}
              />
            </div>
            <FieldError id="range-error" message={rangeError} />
          </div>
          <EditorField
            className="[&>input]:max-w-36"
            label="Se passar na recuperação, a média vira"
            inputMode="decimal"
            value={complementary.setAverageTo}
            onChange={(setAverageTo) => onChange({ setAverageTo })}
            error={errors["complementary.setAverageTo"]}
            flag={flags["complementary.setAverageTo"]}
          />
          <div className="grid gap-2">
            {/* On, it can always be turned off, even if the course lost its minimum. */}
            <SwitchRow
              label="Exige a presença mínima da disciplina"
              hint={
                minimumAttendance === null
                  ? (attendanceError ?? attendanceFlag) // it says the same
                    ? undefined
                    : "Defina a presença mínima na aba Presença para usar isto."
                  : `Hoje: ${formatPercent(minimumAttendance)}`
              }
              checked={complementary.requiresAttendance}
              disabled={minimumAttendance === null && !complementary.requiresAttendance}
              onChange={(requiresAttendance) => onChange({ requiresAttendance })}
              flag={attendanceFlag}
            />
            {minimumAttendance !== null && attendanceIsStale(state, minimumAttendance) && (
              <p className={NOTICE}>
                <TriangleAlert aria-hidden />
                <span className="min-w-0">
                  A presença da regra ({formatPercent(complementary.savedAttendance!)}) não é mais a da disciplina (
                  {formatPercent(minimumAttendance)}). Salve a regra de novo para atualizar.
                </span>
              </p>
            )}
            <FieldError id="attendance-error" message={attendanceError} />
          </div>
          <p className="text-sm text-muted-foreground">Se não passar, a média continua a mesma.</p>
        </>
      )}
    </EditorCard>
  );
}

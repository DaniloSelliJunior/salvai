"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen } from "lucide-react";
import { confirmReadingAction, discardReadingAction } from "@/actions/readings";
import { DateField } from "@/components/forms/date-field";
import { Field, SelectField } from "@/components/forms/field";
import { UnsavedGuard, useOpenForm } from "@/components/forms/unsaved-guard";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { DraftFlag } from "@/domain/draft-flag";
import type { TermPeriod } from "@/domain/generate-lessons";
import {
  type AssessmentCorrection,
  type ExistingAssessment,
  type ReviewedAssessment,
  type SyllabusReviewItem,
  assessmentCorrectionErrors,
  assessmentFormValues,
  clearResolutions,
  correctAssessment,
  itemsToConfirm,
  type WorkloadReviewState,
  reviewSyllabus,
  reviewWorkload,
  syllabusConfirmation,
} from "@/domain/reading-review";
import { type CourseDataState, reviewMinimumAttendance, reviewProfessor } from "@/domain/reading-course";
import {
  type PlanRule,
  proposePlanRule,
  reviewRule,
  ruleAssessments,
  ruleConfirmation,
} from "@/domain/reading-rule";
import type { AssessmentKind } from "@/domain/schemas";
import { formatIsoDate, formatPercent, pluralize } from "@/lib/format";
import { MatchDetails, MatchTag, totalsText } from "./assessment-match";
import { CourseDataReview } from "./course-data-review";
import {
  ConfirmBar,
  CorrectionButtons,
  PageTag,
  type ReviewFile,
  ReviewItem,
  ReviewLayout,
  ReviewStatus,
  failureMessage,
} from "./review-parts";
import { ReviewRuleEditor, type RuleDraft } from "./review-rule-editor";
import { RuleReview } from "./rule-review";
import { WorkloadReview } from "./workload-review";

const KIND_LABEL: Record<AssessmentKind, string> = { exam: "Prova", assignment: "Trabalho" };
const KIND_ITEMS = [
  { value: "exam", label: "Prova" },
  { value: "assignment", label: "Trabalho" },
];

// Select needs a string: this one means "no course chosen yet".
const NO_COURSE = "";
const ADJUST_ID = "adjust-rule";
const NO_ASSESSMENTS: ExistingAssessment[] = [];

type ReviewCourse = {
  id: string;
  name: string;
  professor: string | null;
  workloadHours: number | null;
  minimumAttendance: number | null;
  hasSavedRule: boolean; // one the average uses
  hasRule: boolean; // also one this version cannot read: confirming would replace it
};

// "Confirmar 4 itens e a regra"
function confirmLabel(itemCount: number, data: string | null, rule: boolean): string {
  const what = itemCount > 0 ? pluralize(itemCount, "item", "itens") : data;
  if (rule) return what ? `Confirmar ${what} e a regra` : "Confirmar a regra";
  return `Confirmar ${what ?? "0 itens"}`;
}

// Review of a "Ler plano" reading: the exams and assignments read, each
// with its [!], the form inside the item, the grading rule that came with
// them and "Confirmar N itens e a regra".
export function SyllabusReview({
  jobId,
  file,
  term,
  courses,
  existing,
  initialCourseId,
  courseFlags,
  initialItems,
  initialWorkload,
  initialCourseData,
  planRule,
}: {
  jobId: string;
  file: ReviewFile;
  term: TermPeriod;
  courses: ReviewCourse[];
  // The assessments each course already has, by course id.
  existing: Record<string, ExistingAssessment[]>;
  initialCourseId: string | null;
  courseFlags: DraftFlag[];
  initialItems: SyllabusReviewItem[];
  initialWorkload: WorkloadReviewState;
  initialCourseData: CourseDataState;
  planRule: PlanRule | null; // null: the plan says nothing about the average
}) {
  const [items, setItems] = useState(initialItems);
  const [workload, setWorkload] = useState(initialWorkload);
  const [courseData, setCourseData] = useState(initialCourseData);
  const [courseId, setCourseId] = useState<string | null>(initialCourseId);
  const [editing, setEditing] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof AssessmentCorrection, string>>>({});
  const [page, setPage] = useState<number | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const correctionForm = useOpenForm();
  // The rule: what the student chose in the box (null: nothing yet), the rule
  // adjusted in the form (null: the one that came with the reading) and the
  // form itself, while it is open in the place of the review.
  const [use, setUse] = useState<boolean | null>(null);
  const [adjusted, setAdjusted] = useState<RuleDraft | null>(null);
  const [adjusting, setAdjusting] = useState<{ draft: RuleDraft; opened: string } | null>(null);
  const backToAdjust = useRef(false);
  const decided = JSON.stringify([items, workload, courseData, courseId, use, adjusted]);
  const [initial] = useState(decided);

  const course = courses.find((candidate) => candidate.id === courseId);
  const workloadReview = reviewWorkload(workload, course?.workloadHours ?? null);
  const workloadHours = workloadReview.toSave;
  const current = (courseId ? existing[courseId] : undefined) ?? NO_ASSESSMENTS;
  const professor = reviewProfessor(courseData.professor, course?.professor ?? null);
  const attendance = reviewMinimumAttendance(courseData.minimumAttendance, course?.minimumAttendance ?? null);
  // What the course will have after "Confirmar": the rule is checked with it.
  const minimumAttendance = attendance.toSave ?? attendance.current;
  const savesDetails = professor.toSave !== null || attendance.toSave !== null;
  const savesCourseData = savesDetails || workloadHours !== null;
  const context = useMemo(
    () => ({ term, courseId, existing: current, savesCourseData }),
    [term, courseId, current, savesCourseData],
  );

  const ruleOver = useMemo(() => {
    const { response = null, names = [] } = planRule ?? {};
    if (!response) return null;
    return (list: SyllabusReviewItem[]) => {
      const assessments = ruleAssessments(reviewSyllabus(list, context).items, current);
      const draft = adjusted ?? proposePlanRule(response, names, assessments, minimumAttendance);
      return { assessments, draft, review: reviewRule(draft, assessments, minimumAttendance) };
    };
  }, [planRule, context, current, adjusted, minimumAttendance]);
  const rule = useMemo(() => ruleOver?.(items) ?? null, [ruleOver, items]);
  // From the reading as it came: the box does not change by itself while the
  // student works on the items.
  const usedByDefault = useMemo(
    () => !course?.hasRule && (ruleOver?.(initialItems).review.ready ?? false),
    [course?.hasRule, ruleOver, initialItems],
  );
  const usesRule = rule !== null && (use ?? usedByDefault);

  const review = useMemo(
    () => reviewSyllabus(items, { ...context, rule: usesRule && rule ? { covered: rule.review.covered } : null }),
    [items, context, usesRule, rule],
  );
  const pendingFields = [
    { label: "Professor(a)", ...professor },
    { label: "Presença mínima", ...attendance },
  ].filter((field) => field.pending);
  const pendingCount = review.pendingCount + (workloadReview.pending ? 1 : 0) + pendingFields.length;

  const update = (key: string, change: (item: SyllabusReviewItem) => SyllabusReviewItem) => {
    setItems((list) => list.map((item) => (item.key === key ? change(item) : item)));
    setItemErrors((errors) => {
      const rest = { ...errors };
      delete rest[key];
      return rest;
    });
  };
  const close = () => {
    setEditing(null);
    setFormErrors({});
  };

  function save(item: ReviewedAssessment, form: FormData) {
    const correction: AssessmentCorrection = {
      name: String(form.get("name") ?? ""),
      kind: form.get("kind") === "assignment" ? "assignment" : "exam",
      date: String(form.get("date") ?? ""),
      weight: String(form.get("weight") ?? ""),
    };
    const errors = assessmentCorrectionErrors(correction);
    if (Object.keys(errors).length > 0) return setFormErrors(errors);
    update(item.key, (current) => correctAssessment(current, correction));
    close();
  }

  // Only a choice is missing: these have no [!].
  const undecidedCount = review.items.filter(
    (item) => item.pending && (item.flags.length === 0 || (item.acceptable && item.accepted)),
  ).length;
  const markedCount = pendingCount - undecidedCount - pendingFields.length;
  const pendingReason = [
    markedCount > 0 &&
      `Resolva ${pluralize(markedCount, "item marcado", "itens marcados")} com [!]: corrija, aceite, desmarque ou descarte.`,
    undecidedCount > 0 && `Escolha o que vale em ${pluralize(undecidedCount, "avaliação que já existe", "avaliações que já existem")}.`,
    ...pendingFields.map((field) => (field.error ? `Corrija o campo ${field.label}.` : `Escolha o que vale em ${field.label}.`)),
  ]
    .filter(Boolean)
    .join(" ");
  const blockedReason = review.courseMissing
    ? "Escolha a disciplina deste plano para confirmar."
    : pendingCount > 0
      ? pendingReason
      : usesRule && !rule?.review.result.ok
        ? "Falta preencher a regra de média: ajuste a regra ou desmarque “Usar esta regra”."
        : review.canConfirm
          ? null
          : review.items.length > 0 && review.totals.same === review.items.length
            ? "Nada para salvar: tudo já está cadastrado. Você pode descartar a leitura."
            : "Inclua ao menos um item para confirmar.";

  // Another course has other assessments: everything is compared again, and
  // the choices and errors were about the old one.
  function chooseCourse(id: string | null) {
    if (id === courseId) return;
    setCourseId(id);
    setItems(clearResolutions);
    setCourseData((data) => ({
      professor: { ...data.professor, resolution: null },
      minimumAttendance: { ...data.minimumAttendance, resolution: null },
    }));
    setUse(null); // the other course may already have a rule
    setItemErrors({});
    setServerError(null);
  }

  function closeRule() {
    backToAdjust.current = true;
    setAdjusting(null);
  }
  // The review is on the screen again: back to the button that left it.
  useEffect(() => {
    if (adjusting || !backToAdjust.current) return;
    backToAdjust.current = false;
    document.getElementById(ADJUST_ID)?.focus();
  }, [adjusting]);

  async function confirm() {
    if (!courseId) return;
    const included = itemsToConfirm(review.items);
    const result = await confirmReadingAction(jobId, {
      ...syllabusConfirmation(review, courseId, workloadReview.kept ? "" : workload.value),
      professor: { value: courseData.professor.value, resolution: courseData.professor.resolution },
      minimumAttendance: { value: courseData.minimumAttendance.value, resolution: courseData.minimumAttendance.resolution },
      rule: usesRule && rule ? ruleConfirmation(rule.review.result, review, course?.hasRule ?? false) : null,
    });
    // On success the action redirects; here only a failure comes back.
    setServerError(failureMessage(result));
    if (result.reason === "invalid")
      setItemErrors(
        Object.fromEntries(Object.entries(result.items).map(([index, message]) => [included[Number(index)]?.key, message])),
      );
  }

  const courseItems = courses.map((course) => ({ value: course.id, label: course.name }));

  const adjustingChanged = adjusting !== null && JSON.stringify(adjusting.draft.state) !== adjusting.opened;

  return (
    <ReviewLayout file={file} page={page}>
      {adjusting && rule && (
        <ReviewRuleEditor
          draft={adjusting.draft}
          changed={adjustingChanged}
          file={file}
          text={planRule?.text ?? null}
          assessments={rule.assessments}
          minimumAttendance={minimumAttendance}
          onChange={(update) => setAdjusting((now) => now && { ...now, draft: update(now.draft) })}
          onUse={() => {
            setAdjusted(adjusting.draft);
            setUse(true);
            closeRule();
          }}
          onCancel={closeRule}
          onShowPage={setPage}
        />
      )}
      {/* Hidden, not unmounted: a correction still open is not lost. */}
      <div hidden={adjusting !== null} className={adjusting ? undefined : "grid min-w-0 grid-cols-1 gap-5"}>
        <div className="grid grid-cols-1 gap-2">
          <Label htmlFor="review-course">Disciplina do plano</Label>
          <Select
            items={courseItems}
            value={courseId ?? NO_COURSE}
            onValueChange={(value) => chooseCourse(value ? String(value) : null)}
          >
            <SelectTrigger id="review-course" className="w-full sm:max-w-md">
              <SelectValue placeholder="Escolha a disciplina" />
            </SelectTrigger>
            <SelectContent>
              {courseItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {courseFlags.map((flag) => (
            // About the course the plan seems to be from: information, the
            // choice above decides.
            <p key={flag.code} className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <BookOpen className="mt-0.5 size-4 shrink-0" aria-hidden />
              {flag.message}
            </p>
          ))}
        </div>

        <ReviewStatus
          pendingCount={pendingCount}
          summary={review.courseMissing || review.items.length === 0 ? null : totalsText(review.totals)}
          warning={review.weightsWarning}
        />

        <CourseDataReview
          file={file}
          state={courseData}
          professor={professor}
          minimumAttendance={attendance}
          onChange={setCourseData}
          onShowPage={setPage}
        />

        <WorkloadReview file={file} state={workload} review={workloadReview} onChange={setWorkload} onShowPage={setPage} />

        {review.items.length === 0 ? (
          <p className="rounded-[20px] border-2 border-dashed border-border-strong px-5 py-5 text-[15px] text-muted-foreground">
            {!savesCourseData
              ? "Nenhuma avaliação nesta leitura. Descarte a leitura e cadastre à mão."
              : "Nenhuma avaliação nesta leitura. Cadastre as avaliações à mão."}
          </p>
        ) : (
          <ul className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border" aria-label="Avaliações lidas">
            {review.items.map((item) => {
              const isEditing = editing === item.key;
              const values = assessmentFormValues(item);
              return (
                <ReviewItem
                  key={item.key}
                  label={item.name}
                  included={item.included}
                  onIncludedChange={(included) => update(item.key, (current) => ({ ...current, included }))}
                  status={item}
                  accepted={item.accepted}
                  editing={isEditing}
                  onEdit={() => {
                    setEditing(item.key);
                    setFormErrors({});
                  }}
                  title={item.name}
                  tags={
                    <>
                      {!review.courseMissing && <MatchTag item={item} />}
                      <PageTag file={file} page={item.page} onShowPage={setPage} />
                    </>
                  }
                  settled={item.match.type === "same" && !item.pending}
                  extra={
                    item.included &&
                    (item.match.type === "fill" || item.match.type === "conflict") && (
                      <MatchDetails
                        item={item}
                        hasSavedRule={usesRule || (course?.hasSavedRule ?? false)}
                        onChoose={(resolution) => update(item.key, (current) => ({ ...current, resolution }))}
                      />
                    )
                  }
                  details={
                    <>
                      {item.kind === null ? "Tipo não informado" : KIND_LABEL[item.savedKind]} ·{" "}
                      {item.date ? formatIsoDate(item.date) : item.dateText ? `“${item.dateText}”` : "sem data"} ·{" "}
                      {item.weight !== null
                        ? `peso ${formatPercent(item.weight)}`
                        : item.weightText
                          ? `peso “${item.weightText}”`
                          : usesRule && rule?.review.covered.has(item.key)
                            ? "peso pela regra"
                            : "sem peso"}
                    </>
                  }
                  error={itemErrors[item.key]}
                >
                  {isEditing && (
                    <form
                      ref={correctionForm.ref}
                      className="grid gap-4 rounded-[18px] border-2 border-border bg-surface p-4"
                      aria-label={`Corrigir ${item.name}`}
                      noValidate
                      onSubmit={(event) => {
                        event.preventDefault();
                        save(item, new FormData(event.currentTarget));
                      }}
                    >
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field name="name" label="Nome" defaultValue={values.name} error={formErrors.name} maxLength={80} />
                        <SelectField name="kind" label="Tipo" items={KIND_ITEMS} defaultValue={values.kind} />
                        <DateField
                          name="date"
                          label="Data"
                          defaultValue={values.date}
                          error={formErrors.date}
                          hint={item.dateText ? `No plano: “${item.dateText}”. Vazio = sem data.` : "Vazio = sem data."}
                          min={term.startDate}
                          max={term.endDate}
                        />
                        <Field
                          name="weight"
                          label="Peso (%)"
                          inputMode="decimal"
                          defaultValue={values.weight}
                          error={formErrors.weight}
                          hint={item.weightText ? `No plano: “${item.weightText}”. Vazio = sem peso.` : "Ex.: 30. Vazio = sem peso."}
                        />
                      </div>
                      <CorrectionButtons
                        canAccept={item.acceptable}
                        onAccept={() => {
                          update(item.key, (current) => ({ ...current, accepted: true }));
                          close();
                        }}
                        onDiscard={() => {
                          setItems((list) => list.filter((other) => other.key !== item.key));
                          close();
                        }}
                        onCancel={close}
                      />
                    </form>
                  )}
                </ReviewItem>
              );
            })}
          </ul>
        )}

        {planRule && (
          <RuleReview
            file={file}
            plan={planRule}
            review={rule?.review ?? null}
            used={usesRule}
            hasRule={course?.hasRule ?? false}
            adjustId={ADJUST_ID}
            onUse={setUse}
            onAdjust={() => {
              if (!rule) return;
              const draft = { state: rule.review.state, flags: rule.draft.flags };
              setAdjusting({ draft, opened: JSON.stringify(draft.state) });
            }}
            onShowPage={setPage}
          />
        )}

        <ConfirmBar
          label={confirmLabel(review.includedCount, savesDetails ? "dados da disciplina" : workloadHours !== null ? "carga horária" : null, usesRule)}
          blockedReason={blockedReason}
          error={serverError}
          onConfirm={confirm}
          onDiscard={async () => failureMessage(await discardReadingAction(jobId))}
        />
      </div>
      <UnsavedGuard hasChanges={() => decided !== initial || adjustingChanged || correctionForm.changed()} />
    </ReviewLayout>
  );
}

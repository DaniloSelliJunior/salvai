"use client";

import { Info } from "lucide-react";
import { Field } from "@/components/forms/field";
import type { CourseDataState, CourseField, CourseFieldSource, ReviewedCourseField } from "@/domain/reading-course";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageTag, ResolutionChoice, type ReviewFile } from "./review-parts";

// Above this, the text of the plan is folded (the same limit as in Notas).
const LONG_TEXT = 240;

// The professor and the minimum attendance of the course in the review of a
// plan: two fields filled with what was read, each with the text of the plan
// under it. A value different from the one the course has asks which counts.
export function CourseDataReview({
  file,
  state,
  professor,
  minimumAttendance,
  onChange,
  onShowPage,
}: {
  file: ReviewFile;
  state: CourseDataState;
  professor: ReviewedCourseField<string>;
  minimumAttendance: ReviewedCourseField<number>;
  onChange: (state: CourseDataState) => void;
  onShowPage: (page: number) => void;
}) {
  const change = (field: keyof CourseDataState, values: Partial<CourseField>) =>
    onChange({ ...state, [field]: { ...state[field], ...values } });
  // Another value is another question.
  const type = (field: keyof CourseDataState) => (event: React.ChangeEvent<HTMLInputElement>) =>
    change(field, { value: event.currentTarget.value, resolution: null });

  return (
    <section
      aria-label="Dados da disciplina"
      className={cn(
        "grid grid-cols-1 gap-5 rounded-[20px] border-2 border-b-[5px] border-border px-4 py-4 sm:grid-cols-2 sm:px-5",
        (professor.pending || minimumAttendance.pending) && "bg-highlight-soft",
      )}
    >
      <div className="grid min-w-0 content-start gap-3">
        <Field
          name="professor"
          label="Professor(a)"
          value={state.professor.value}
          onChange={type("professor")}
          error={professor.error ?? undefined}
          hint={hint(professor.current)}
        />
        <Source source={state.professor.source} file={file} onShowPage={onShowPage} absent="O plano não informa o nome." />
        {professor.conflict && (
          <ResolutionChoice
            label="Qual vale em Professor(a)"
            sentence="O nome do plano é diferente do que está na disciplina."
            keep={`Manter ${professor.current}`}
            use={`Usar ${professor.read}`}
            stacked
            resolution={state.professor.resolution}
            onChoose={(resolution) => change("professor", { resolution })}
          />
        )}
      </div>
      <div className="grid min-w-0 content-start gap-3">
        <Field
          name="minimumAttendance"
          label="Presença mínima (%)"
          inputMode="decimal"
          value={state.minimumAttendance.value}
          onChange={type("minimumAttendance")}
          error={minimumAttendance.error ?? undefined}
          hint={hint(minimumAttendance.current === null ? null : formatPercent(minimumAttendance.current))}
        />
        <Source
          source={state.minimumAttendance.source}
          file={file}
          onShowPage={onShowPage}
          absent="O plano não informa a presença mínima."
        />
        {minimumAttendance.conflict && minimumAttendance.current !== null && minimumAttendance.read !== null && (
          <ResolutionChoice
            label="Qual vale em Presença mínima"
            sentence="O valor do plano é diferente do que está na disciplina."
            keep={`Manter ${formatPercent(minimumAttendance.current)}`}
            use={`Usar ${formatPercent(minimumAttendance.read)}`}
            resolution={state.minimumAttendance.resolution}
            onChoose={(resolution) => change("minimumAttendance", { resolution })}
          />
        )}
      </div>
    </section>
  );
}

const hint = (current: string | null) =>
  current === null ? "Vazio = não preencher." : `Na disciplina: ${current}. Vazio = fica como está.`;

// What the plan says, as plain text, and what the app did with it.
function Source({
  source,
  file,
  onShowPage,
  absent,
}: {
  source: CourseFieldSource;
  file: ReviewFile;
  onShowPage: (page: number) => void;
  absent: string;
}) {
  if (source.type === "absent") return <p className="text-sm text-muted-foreground">{absent}</p>;
  const note =
    source.type === "computed"
      ? `Conta do app: 100% − ${source.absences}% de faltas.`
      : source.type === "unread"
        ? "O app não achou uma porcentagem clara nesse trecho. Digite, se souber."
        : null;
  const text = `“${source.text}”`;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-1.5 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-center gap-2">
        {source.text.length > LONG_TEXT ? (
          <details className="min-w-0">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-link">O que o plano diz</summary>
            <p className="break-words whitespace-pre-line">{text}</p>
          </details>
        ) : (
          <span className="min-w-0 break-words">No plano: {text}</span>
        )}
        {source.page !== null && <PageTag file={file} page={source.page} onShowPage={onShowPage} />}
      </div>
      {note && (
        <p className="flex items-start gap-1.5">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {note}
        </p>
      )}
    </div>
  );
}

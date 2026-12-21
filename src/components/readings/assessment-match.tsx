"use client";

import { ArrowRight, Check, CirclePlus, Equal, Info, RefreshCw, TriangleAlert } from "lucide-react";
import { choiceStyle } from "@/components/forms/choice-style";
import { Badge } from "@/components/ui/badge";
import type { AssessmentChange, Resolution, ReviewedAssessment, SyllabusReview } from "@/domain/reading-review";
import type { AssessmentKind } from "@/domain/schemas";
import { formatIsoDate, formatPercent, pluralize } from "@/lib/format";

// What an item of the plan is for the chosen course (AGENTS.md, section 7.3):
// new, already there (with what the plan changes and, in a conflict, the
// choice) or equal. Everything comes from matchAssessment().

const list = new Intl.ListFormat("pt-BR", { type: "conjunction" });

const FIELD: Record<AssessmentChange["field"], { label: string; noun: string }> = {
  date: { label: "Data", noun: "a data" },
  weight: { label: "Peso", noun: "o peso" },
  kind: { label: "Tipo", noun: "o tipo" },
};
const KIND: Record<AssessmentKind, string> = { exam: "prova", assignment: "trabalho" };

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function valuesOf(change: AssessmentChange): { from: string; to: string } {
  switch (change.field) {
    case "date":
      return { from: change.from ? formatIsoDate(change.from) : "sem data", to: formatIsoDate(change.to) };
    case "weight":
      return { from: change.from === null ? "sem peso" : formatPercent(change.from), to: formatPercent(change.to) };
    case "kind":
      return { from: KIND[change.from], to: KIND[change.to] };
  }
}

export function MatchTag({ item }: { item: ReviewedAssessment }) {
  if (item.included && item.match.type === "conflict" && item.resolution === null)
    return (
      <Badge variant="uncertain" className="border-highlight-edge">
        <TriangleAlert aria-hidden />
        Confira
      </Badge>
    );
  const [Icon, text] =
    item.match.type === "new"
      ? [CirclePlus, "Nova"]
      : item.match.type === "same"
        ? [Equal, "Já cadastrada, igual ao plano"]
        : [RefreshCw, "Já existe"];
  // "Já cadastrada, igual ao plano" breaks in two lines on a phone.
  return (
    <Badge variant="neutral" className="h-auto min-h-6 shrink whitespace-normal">
      <Icon aria-hidden />
      {text}
    </Badge>
  );
}

// "4 avaliações no plano: 2 já existem, 1 igual e 1 nova."
export function totalsText({ existing, same, new: created }: SyllabusReview["totals"]): string {
  const parts = [
    existing > 0 && pluralize(existing, "já existe", "já existem"),
    same > 0 && pluralize(same, "igual", "iguais"),
    created > 0 && pluralize(created, "nova", "novas"),
  ].filter((part) => part !== false);
  return `${pluralize(existing + same + created, "avaliação", "avaliações")} no plano: ${list.format(parts)}.`;
}

// Below the name and the summary of an assessment the course already has.
export function MatchDetails({
  item,
  hasSavedRule,
  onChoose,
}: {
  item: ReviewedAssessment;
  hasSavedRule: boolean; // then the average goes by the weights of the rule
  onChoose: (resolution: Resolution) => void;
}) {
  const { match } = item;
  if (match.type !== "fill" && match.type !== "conflict") return null;
  const change = (field: AssessmentChange["field"]) => match.changes.find((entry) => entry.field === field);
  const lines = [
    { field: "date" as const, plan: item.date && formatIsoDate(item.date) },
    { field: "weight" as const, plan: item.weight !== null && formatPercent(item.weight) },
    // The kind only when it differs.
    { field: "kind" as const, plan: change("kind") ? KIND[item.savedKind] : null },
  ].filter((line) => line.plan);
  const differing = match.changes.filter((entry) => entry.kind === "differs");

  return (
    <div className="grid gap-3">
      <dl className="grid gap-1.5 rounded-[14px] border-2 border-border bg-muted px-3 py-2.5 text-sm">
        {lines.map(({ field, plan }) => {
          const changed = change(field);
          return (
            <div key={field} className="flex flex-wrap items-center gap-x-2">
              <dt className="w-11 shrink-0 font-semibold">{FIELD[field].label}</dt>
              <dd className="flex min-w-0 flex-wrap items-center gap-x-2">
                {changed ? (
                  <>
                    <span className="text-muted-foreground">
                      <span className="sr-only">Na disciplina: </span>
                      {valuesOf(changed).from}
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="font-semibold">
                      <span className="sr-only">No plano: </span>
                      {plan}
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">{plan} · igual</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>

      {match.type === "fill" ? (
        <p className="text-sm text-muted-foreground">
          O plano só preenche o que estava vazio. Nada que você digitou é trocado, e as notas ficam.
        </p>
      ) : (
        <Choice name={item.name} differing={differing} resolution={item.resolution} onChoose={onChoose} />
      )}

      {match.weightChangesGrade && (
        <p className="flex items-center gap-1.5 text-sm font-semibold">
          <Info className="size-4 shrink-0" aria-hidden />
          {hasSavedRule
            ? "Este peso só vale se a regra da disciplina o usar. Confira a regra em Notas."
            : "O peso muda a sua média."}
        </p>
      )}
    </div>
  );
}

// One choice for the whole item; nothing is preselected.
function Choice({
  name,
  differing,
  resolution,
  onChoose,
}: {
  name: string;
  differing: AssessmentChange[];
  resolution: Resolution | null;
  onChoose: (resolution: Resolution) => void;
}) {
  const only = differing.length === 1 ? differing[0] : null;
  const subject = upperFirst(list.format(differing.map((change) => FIELD[change.field].noun)));
  const sentence = only
    ? `${subject} do plano é diferente ${only.field === "date" ? "da" : "do"} que está na disciplina.`
    : `${subject} do plano são diferentes dos que estão na disciplina.`;
  const options: { value: Resolution; label: string }[] = [
    { value: "keep", label: only ? `Manter ${valuesOf(only).from}` : "Manter o que está" },
    { value: "plan", label: only ? `Usar ${valuesOf(only).to} do plano` : "Usar o do plano" },
  ];
  return (
    <div className="grid gap-2">
      <p className="text-sm">{sentence} Escolha qual vale:</p>
      <div role="group" aria-label={`Qual vale em ${name}`} className="grid grid-cols-2 gap-2 sm:max-w-md">
        {options.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={resolution === value}
            onClick={() => onChoose(value)}
            className={choiceStyle(resolution === value, "py-1.5")}
          >
            {resolution === value && <Check className="size-4 shrink-0" aria-hidden />}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

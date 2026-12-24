import { CircleCheck } from "lucide-react";
import { Toni } from "@/components/brand/toni";
import { pluralize } from "@/lib/format";

// The short notice after "Confirmar" on the review screen (stage 2, step 10):
// the action redirects with ?confirmed=schedule|syllabus&count=N (and, for a
// plan, &updated=M: assessments the course already had, and
// &workload=saved, &course=saved (professor or minimum attendance) and
// &rule=saved). Anything
// else in the URL shows nothing. Toni "positivo" next to it: the screen
// showing the notice keeps its other empty states without Toni (one per screen).
export function confirmedMessage(query: Record<string, string | string[] | undefined>): string | null {
  const count = Number(query.count);
  const updated = Number(query.updated ?? 0);
  if (![count, updated].every((value) => Number.isInteger(value) && value >= 0 && value <= 1000)) return null;
  if (query.confirmed === "schedule")
    return count > 0
      ? `${pluralize(count, "horário salvo", "horários salvos")} da leitura. As aulas já estão no calendário.`
      : null;
  if (query.confirmed !== "syllabus") return null;
  // No assessment moved: the plan only brought data of the course, or every conflict
  // was answered with "Manter".
  const rule = query.rule === "saved" ? "Regra de média salva." : null;
  if (count === 0 && updated === 0) {
    const saved = [query.course === "saved" ? "Dados da disciplina salvos." : query.workload === "saved" && "Carga horária salva.", rule].filter(Boolean).join(" ");
    return `Leitura confirmada. ${saved || "Nenhuma avaliação mudou."}`;
  }
  return `${[
    count > 0 && pluralize(count, "avaliação adicionada", "avaliações adicionadas"),
    updated > 0 && (count > 0 ? pluralize(updated, "atualizada", "atualizadas") : pluralize(updated, "avaliação atualizada", "avaliações atualizadas")),
  ]
    .filter(Boolean)
    .join(", ")}.${rule ? ` ${rule}` : ""}`;
}

export function ConfirmedNotice({ query }: { query: Record<string, string | string[] | undefined> }) {
  const message = confirmedMessage(query);
  if (!message) return null;
  return (
    <div className="flex items-center gap-4 rounded-[18px] border-2 border-ok/30 bg-ok-soft px-4 py-3">
      <p role="status" className="flex flex-1 items-center gap-2 text-[15px] font-semibold text-ok">
        <CircleCheck className="size-5 shrink-0" aria-hidden />
        {message}
      </p>
      <Toni pose="positivo" size={96} phoneSize={64} />
    </div>
  );
}

import { CircleCheck } from "lucide-react";
import { pluralize } from "@/lib/format";

// The short notice after "Confirmar" on the review screen (stage 2, step 10):
// the action redirects with ?confirmed=schedule|syllabus&count=N. Anything
// else in the URL shows nothing.
export function confirmedMessage(query: Record<string, string | string[] | undefined>): string | null {
  const count = Number(query.count);
  if (!Number.isInteger(count) || count < 1 || count > 1000) return null;
  if (query.confirmed === "schedule")
    return `${pluralize(count, "horário salvo", "horários salvos")} da leitura. As aulas já estão no calendário.`;
  if (query.confirmed === "syllabus")
    return `${pluralize(count, "avaliação salva", "avaliações salvas")} da leitura, com a página de origem.`;
  return null;
}

export function ConfirmedNotice({ query }: { query: Record<string, string | string[] | undefined> }) {
  const message = confirmedMessage(query);
  if (!message) return null;
  return (
    <p
      role="status"
      className="flex items-center gap-2 rounded-[18px] border-2 border-ok/30 bg-ok-soft px-4 py-3 text-[15px] font-semibold text-ok"
    >
      <CircleCheck className="size-5 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

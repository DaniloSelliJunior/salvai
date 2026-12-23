import Link from "next/link";
import { BookOpen, CircleCheck, Info, Pencil, TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PlanRuleText = { text: string; page: number | null; materialId: string };

// Soft yellow, "check this".
export const NOTICE =
  "flex items-start gap-2 rounded-[14px] border border-highlight-edge bg-highlight-soft px-4 py-3 text-[15px] [&>svg]:mt-0.5 [&>svg]:size-[18px] [&>svg]:shrink-0";
const LONG = 240;

// Where the rule in use comes from: the default one is announced, never
// passed off as the plan's; "Editar regra" opens the editor (without
// `editHref`, as in the simulation, no button); and the text copied from the
// plan, as text.
export function RuleSource({
  isDefaultRule,
  savedRuleInvalid,
  planRule,
  editHref,
}: {
  isDefaultRule: boolean;
  savedRuleInvalid: boolean;
  planRule: PlanRuleText | null;
  editHref?: string;
}) {
  const edit = editHref && (
    <Link href={editHref} className={cn(buttonVariants({ variant: "outline" }))}>
      <Pencil aria-hidden />
      Editar regra
    </Link>
  );
  return (
    <div className="grid gap-3">
      {savedRuleInvalid && (
        <p className={NOTICE}>
          <TriangleAlert aria-hidden />
          <span className="min-w-0">A regra salva desta disciplina não pôde ser lida. A conta usa a regra padrão, e a regra salva não foi apagada.</span>
        </p>
      )}
      {isDefaultRule ? (
        <div className={`${NOTICE} max-sm:flex-wrap sm:items-center`}>
          <Info aria-hidden />
          <p className="min-w-56 flex-1">
            Regra padrão: média ponderada das avaliações, aprovação com 6,0. O plano de ensino pode ter outras regras.
          </p>
          {edit}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[15px] font-semibold">
            <CircleCheck className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
            Regra salva
          </p>
          {edit}
        </div>
      )}
      {planRule && <PlanRule {...planRule} />}
    </div>
  );
}

function PlanRule({ text, page, materialId }: PlanRuleText) {
  const source = page !== null && (
    <>
      {" "}
      (
      <a
        href={`/api/materials/${materialId}/file#page=${page}`}
        target="_blank"
        rel="noopener"
        title={`Abrir o plano na página ${page}`}
        className="font-semibold text-link underline-offset-4 hover:underline"
      >
        p. {page}
      </a>
      )
    </>
  );
  return (
    <div className="flex items-start gap-2 text-[15px]">
      <BookOpen className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 break-words">
        <span className="font-semibold">Regras lidas do plano{source}:</span>{" "}
        {text.length <= LONG ? (
          <span className="whitespace-pre-line">{text}</span>
        ) : (
          <details>
            <summary className="cursor-pointer text-link">Ver o texto copiado</summary>
            <p className="mt-1 whitespace-pre-line">{text}</p>
          </details>
        )}
      </div>
    </div>
  );
}

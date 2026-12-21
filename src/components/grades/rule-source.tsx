import { BookOpen, Info, TriangleAlert } from "lucide-react";

const NOTICE =
  "flex items-start gap-2 rounded-[14px] border border-highlight-edge bg-highlight-soft px-4 py-3 text-[15px] [&>svg]:mt-0.5 [&>svg]:size-[18px] [&>svg]:shrink-0";
const LONG = 240;

// Where the rule in use comes from: the default one is announced, never
// passed off as the plan's; and the text copied from the plan, as text.
export function RuleSource({
  isDefaultRule,
  savedRuleInvalid,
  planRule,
}: {
  isDefaultRule: boolean;
  savedRuleInvalid: boolean;
  planRule: { text: string; page: number | null; materialId: string } | null;
}) {
  return (
    <div className="grid gap-3">
      {savedRuleInvalid && (
        <p className={NOTICE}>
          <TriangleAlert aria-hidden />
          <span className="min-w-0">A regra salva desta disciplina não pôde ser lida. A conta usa a regra padrão, e a regra salva não foi apagada.</span>
        </p>
      )}
      {isDefaultRule && (
        <p className={NOTICE}>
          <Info aria-hidden />
          <span className="min-w-0">
            Regra padrão: média ponderada das avaliações, aprovação com 6,0. O plano de ensino pode ter outras regras.
          </span>
        </p>
      )}
      {planRule && <PlanRule {...planRule} />}
    </div>
  );
}

function PlanRule({ text, page, materialId }: { text: string; page: number | null; materialId: string }) {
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

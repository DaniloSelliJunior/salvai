import { UserX } from "lucide-react";
import { GradeField } from "@/components/grades/grade-field";
import { MissedButton } from "@/components/grades/missed-button";
import { Badge } from "@/components/ui/badge";
import type { GradeRow, GradeRowGroup } from "@/domain/grading/grades-view";
import { formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";

// Component / Weight / Grade / Date. One markup for both sizes: from `lg` it
// is a table in one card; below, each component (with its items) becomes a
// card. The roles are explicit because changing `display` makes browsers
// forget that a table is a table.
export function GradesTable({
  groups,
  actions,
}: {
  groups: GradeRowGroup[];
  actions: (assessmentId: string) => React.ReactNode; // edit and remove
}) {
  return (
    <div className="lg:overflow-hidden lg:rounded-[20px] lg:border-2 lg:border-b-[5px] lg:border-border">
      <table role="table" aria-label="Avaliações e notas" className="w-full max-lg:grid max-lg:gap-3">
        <thead role="rowgroup" className="max-lg:sr-only">
          <tr role="row" className="bg-muted text-left text-sm">
            <Head className="pl-5">Componente</Head>
            <Head>Peso</Head>
            <Head>Nota</Head>
            <Head>Data</Head>
            <Head className="pr-3">
              <span className="sr-only">Ações</span>
            </Head>
          </tr>
        </thead>
        {groups.map(({ row, items, partialText }) => (
          <tbody
            key={row.key}
            role="rowgroup"
            className="max-lg:block max-lg:overflow-hidden max-lg:rounded-[20px] max-lg:border-2 max-lg:border-b-[5px] max-lg:border-border lg:border-t-2 lg:border-border"
          >
            <Row row={row} group={items !== null} partialText={partialText} actions={actions} />
            {items?.map((item) => <Row key={item.key} row={item} item actions={actions} />)}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function Head({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <th role="columnheader" scope="col" className={cn("px-3 py-3 font-semibold", className)}>
      {children}
    </th>
  );
}

const CELL = "lg:px-3 lg:py-3 lg:align-middle";

function Row({
  row,
  group = false,
  item = false,
  partialText = null,
  actions,
}: {
  row: GradeRow;
  group?: boolean;
  item?: boolean;
  partialText?: string | null;
  actions: (assessmentId: string) => React.ReactNode;
}) {
  const { assessment } = row;
  return (
    <tr
      role="row"
      className={cn(
        "max-lg:relative max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-2 max-lg:px-4 max-lg:py-4",
        item && "border-t border-border max-lg:pl-8",
      )}
    >
      <th
        role="rowheader"
        scope="row"
        className={cn(
          CELL,
          "min-w-0 text-left font-normal max-lg:col-span-2",
          item ? "lg:pl-12" : "lg:pl-5",
          assessment && "max-lg:min-h-11 max-lg:pr-24",
        )}
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className={cn("min-w-0 break-words", item ? "font-medium" : "font-semibold")}>{row.name}</span>
          {row.minimumText && <Badge variant="outline">mín. {row.minimumText}</Badge>}
        </span>
        {row.note && <span className="mt-0.5 block text-sm text-muted-foreground">{row.note}</span>}
      </th>
      <td role="cell" className={cn(CELL, "text-[15px] whitespace-nowrap tabular-nums")}>
        <CellLabel>Peso</CellLabel>
        {row.weightText}
      </td>
      <td role="cell" className={cn(CELL, "max-lg:order-last max-lg:col-span-2")}>
        {group ? (
          <span className="text-[15px]">
            {partialText === null ? (
              <span className="text-muted-foreground">sem nota</span>
            ) : (
              <>
                <strong className="tabular-nums">{partialText}</strong>
                <span className="text-sm text-muted-foreground"> até agora</span>
              </>
            )}
          </span>
        ) : assessment ? (
          <div className="flex flex-wrap items-start gap-x-2 gap-y-1 lg:flex-nowrap">
            {assessment.missed ? (
              <Badge className="my-2.5">
                <UserX aria-hidden />
                Prova perdida
              </Badge>
            ) : (
              <GradeField assessment={assessment} name={row.name} />
            )}
            {assessment.canBeMissed && (
              <MissedButton assessmentId={assessment.id} name={row.name} missed={assessment.missed} />
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td role="cell" className={cn(CELL, "text-[15px] whitespace-nowrap tabular-nums")}>
        {!group && (
          <>
            <CellLabel>Data</CellLabel>
            {row.date ? formatIsoDate(row.date) : <span className="text-muted-foreground">sem data</span>}
          </>
        )}
      </td>
      {/* On a phone, in the corner of the card, next to the name. */}
      <td role="cell" className={cn(CELL, "max-lg:absolute max-lg:top-2 max-lg:right-2 lg:w-px lg:pr-3")}>
        {assessment && actions(assessment.id)}
      </td>
    </tr>
  );
}

// The column name, inside the card on a phone (there the header is hidden).
function CellLabel({ children }: { children: React.ReactNode }) {
  return <span className="mr-1.5 text-sm text-muted-foreground lg:hidden">{children}</span>;
}

import { UserX } from "lucide-react";
import { GradeField } from "@/components/grades/grade-field";
import { MissedButton } from "@/components/grades/missed-button";
import { SimulatedField } from "@/components/grades/simulated-field";
import { Badge } from "@/components/ui/badge";
import { gradeInputText } from "@/domain/grading/grade-text";
import type { GradeRow, GradeRowGroup, RowAssessment } from "@/domain/grading/grades-view";
import type { SimulationField } from "@/domain/grading/simulation";
import { formatIsoDate } from "@/lib/format";
import { cn } from "@/lib/utils";

// "Simular nota": the rows in `fields` get a simulated field, and every other
// grade is only shown.
export type TableSimulation = {
  fields: ReadonlyMap<string, SimulationField>; // by assessment id
  typed: Readonly<Record<string, string>>;
  errors: Readonly<Record<string, string>>;
  onType: (id: string, text: string) => void;
};

// Component / Weight / Grade / Date. One markup for both sizes: from `lg` it
// is a table in one card; below, each component (with its items) becomes a
// card. The roles are explicit because changing `display` makes browsers
// forget that a table is a table.
export function GradesTable({
  groups,
  actions,
  simulation,
}: {
  groups: GradeRowGroup[];
  actions?: (assessmentId: string) => React.ReactNode; // edit and remove
  simulation?: TableSimulation;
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
              {actions && <span className="sr-only">Ações</span>}
            </Head>
          </tr>
        </thead>
        {groups.map(({ row, items, partialText }) => (
          <tbody
            key={row.key}
            role="rowgroup"
            className="max-lg:block max-lg:overflow-hidden max-lg:rounded-[20px] max-lg:border-2 max-lg:border-b-[5px] max-lg:border-border lg:border-t-2 lg:border-border"
          >
            <Row row={row} group={items !== null} partialText={partialText} actions={actions} simulation={simulation} />
            {items?.map((item) => <Row key={item.key} row={item} item actions={actions} simulation={simulation} />)}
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
  simulation,
}: {
  row: GradeRow;
  group?: boolean;
  item?: boolean;
  partialText?: string | null;
  actions?: (assessmentId: string) => React.ReactNode;
  simulation?: TableSimulation;
}) {
  const { assessment } = row;
  const simulated = assessment && simulation?.fields.get(assessment.id);
  return (
    <tr
      role="row"
      className={cn(
        "max-lg:relative max-lg:grid max-lg:grid-cols-2 max-lg:gap-x-4 max-lg:gap-y-2 max-lg:px-4 max-lg:py-4",
        item && "border-t border-border max-lg:pl-8",
        simulated && "bg-link-soft",
      )}
    >
      <th
        role="rowheader"
        scope="row"
        className={cn(
          CELL,
          "min-w-0 text-left font-normal max-lg:col-span-2",
          item ? "lg:pl-12" : "lg:pl-5",
          actions && assessment && "max-lg:min-h-11 max-lg:pr-24",
        )}
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className={cn("min-w-0 break-words", item ? "font-medium" : "font-semibold")}>{row.name}</span>
          {row.minimumText && <Badge variant="outline">mín. {row.minimumText}</Badge>}
          {simulated && (
            <Badge variant="outline" className="border-link bg-background text-link">
              simulada
            </Badge>
          )}
          {simulated && !simulated.registered && (
            <Badge variant="neutral" className="bg-background">
              não cadastrada
            </Badge>
          )}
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
        ) : assessment && simulated ? (
          <SimulatedField
            id={assessment.id}
            name={row.name}
            max={simulated.max}
            text={simulation!.typed[assessment.id] ?? ""}
            error={simulation!.errors[assessment.id]}
            onType={(text) => simulation!.onType(assessment.id, text)}
          />
        ) : assessment && simulation ? (
          <LockedGrade assessment={assessment} />
        ) : assessment ? (
          <div className="flex flex-wrap items-start gap-x-2 gap-y-1 lg:flex-nowrap">
            {assessment.missed ? (
              <MissedBadge />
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
        {assessment && actions?.(assessment.id)}
      </td>
    </tr>
  );
}

const MissedBadge = () => (
  <Badge className="my-2.5">
    <UserX aria-hidden />
    Prova perdida
  </Badge>
);

// A real grade during the simulation: text, nothing to type in.
function LockedGrade({ assessment: { gradeInput, max, missed } }: { assessment: RowAssessment }) {
  if (missed) return <MissedBadge />;
  if (gradeInput === "") return <span className="text-[15px] text-muted-foreground">sem nota</span>;
  return (
    <span className="text-[15px] tabular-nums">
      <strong>{gradeInput}</strong>
      {max !== 10 && <span className="text-sm text-muted-foreground"> de {gradeInputText(max)}</span>}
    </span>
  );
}

// The column name, inside the card on a phone (there the header is hidden).
function CellLabel({ children }: { children: React.ReactNode }) {
  return <span className="mr-1.5 text-sm text-muted-foreground lg:hidden">{children}</span>;
}

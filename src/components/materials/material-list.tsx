import Link from "next/link";
import {
  CircleCheck,
  Clock,
  ExternalLink,
  FileImage,
  FileSearch,
  FileText,
  Info,
  LoaderCircle,
  PencilLine,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react";
import { cancelReadingAction, dismissReadingAction, retryReadingAction } from "@/actions/readings";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { MaterialReading } from "@/db/ai-jobs";
import type { MaterialUse } from "@/db/material-edits";
import type { Material } from "@/db/materials";
import { type ReadingStatus, isReadingActive, offeredReadings, readingBadge, readingFlowLabel } from "@/domain/ai-reading";
import { NOT_CONFIGURED_MESSAGE } from "@/domain/ai-retry";
import { formatBytes, formatInstant } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ListFocus } from "./list-focus";
import { MaterialMenu } from "./material-menu";
import { ReadingAutoRefresh } from "./reading-auto-refresh";
import { ReadingButtons } from "./reading-buttons";

export type MaterialWithReading = Material & { reading: MaterialReading | null; use: MaterialUse };

const statusIcon: Record<ReadingStatus, typeof Clock> = {
  pending: Clock,
  running: LoaderCircle,
  awaiting_review: FileSearch,
  failed: TriangleAlert,
  completed: CircleCheck,
  discarded: Clock,
};

// Where the manual entry of a failed reading is: the schedule and the
// assessments are entered per course (docs/especificacao.md, section 7.3.1). A file of
// the term goes to the list of courses.
export function manualEntryHref(termId: string, material: Pick<Material, "courseId">, flow: MaterialReading["flow"]) {
  if (!material.courseId) return `/terms/${termId}#disciplinas`;
  const course = `/terms/${termId}/courses/${material.courseId}`;
  return flow === "schedule" ? `${course}#horario` : `${course}/grades`;
}

// The review screen of a reading (stage 2, step 10).
export const reviewHref = (termId: string, jobId: string) => `/terms/${termId}/readings/${jobId}`;

// Which file a button of the list is about, only for a screen reader.
const OfFile = ({ name }: { name: string }) => <span className="sr-only">: {name}</span>;

// Materials of a course (or of the term), newest first. Each row opens the
// file in a new tab through GET /api/materials/[id]/file, and shows the state
// of its latest AI reading, refreshed while it is in the queue or running.
// A file with no reading open offers "Ler plano" and "Ler horário"; the line
// above the list says where the file goes, or why the buttons are off.
export function MaterialList({
  termId,
  materials,
  courses,
  aiConfigured,
  empty,
  emptyHint = 'Use o botão "Enviar arquivo" no topo da página.',
  compactEmpty = false,
}: {
  termId: string;
  materials: MaterialWithReading[];
  courses: { id: string; name: string }[]; // of the term
  aiConfigured: boolean;
  empty: string;
  emptyHint?: string;
  compactEmpty?: boolean; // the screen already shows a Toni (one per screen)
}) {
  if (materials.length === 0)
    return (
      <ListFocus count={0}>
        <EmptyState title={empty} description={emptyHint} pose="estudando" compact={compactEmpty} />
      </ListFocus>
    );
  const active = materials.some((m) => m.reading && isReadingActive(m.reading.status));
  const offered = new Map(materials.map((m) => [m.id, offeredReadings(m, m.reading?.status ?? null, courses.length > 0)]));
  const noteId = "reading-note";

  return (
    <ListFocus count={materials.length}>
      <ReadingAutoRefresh active={active} />
      {[...offered.values()].some((flows) => flows.length > 0) && (
        <p id={noteId} className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {aiConfigured ? "Na leitura, o arquivo vai para o Google." : NOT_CONFIGURED_MESSAGE}
        </p>
      )}
      <ul className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border">
        {materials.map((material) => {
          const isPdf = material.mimeType === "application/pdf";
          const Icon = isPdf ? FileText : FileImage;
          const { reading } = material;
          const flows = offered.get(material.id) ?? [];
          const badge = reading && readingBadge(reading.status);
          const StatusIcon = reading && statusIcon[reading.status];
          return (
            <li key={material.id} className="border-b-2 border-border last:border-b-0">
              <div className="flex items-center">
                <a
                  href={`/api/materials/${material.id}/file`}
                  target="_blank"
                  rel="noopener"
                  className="group flex min-w-0 flex-1 items-center gap-4 py-4 pr-2 pl-5 outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-muted text-muted-foreground group-hover:bg-background">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{material.originalName}</span>
                    <span className="block text-sm text-muted-foreground tabular-nums">
                      {isPdf ? "PDF" : "Imagem"} · {formatBytes(material.sizeBytes)} · enviado em{" "}
                      {formatInstant(material.uploadedAt)}
                    </span>
                  </span>
                  {reading && badge && StatusIcon && (
                    // On a phone only the icon shows; the words stay for screen
                    // readers (docs/especificacao.md, section 16).
                    <Badge variant={badge.tone} className="shrink-0">
                      <StatusIcon
                        aria-hidden
                        className={cn(reading.status === "running" && "motion-safe:animate-spin")}
                      />
                      <span className="sr-only">Leitura do {readingFlowLabel[reading.flow]}: </span>
                      <span className="max-sm:sr-only">{badge.label}</span>
                    </Badge>
                  )}
                  <ExternalLink className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                  <span className="sr-only">(abre em nova aba)</span>
                </a>
                <MaterialMenu
                  material={{
                    id: material.id,
                    originalName: material.originalName,
                    courseId: material.courseId,
                    use: material.use,
                    reading,
                  }}
                  courses={courses}
                />
              </div>
              {reading && isReadingActive(reading.status) && (
                <form action={cancelReadingAction.bind(null, reading.jobId, false)} className="px-5 pb-4 sm:pl-[80px]">
                  <Button type="submit" variant="destructive">
                    <X aria-hidden />
                    Cancelar leitura
                    <OfFile name={material.originalName} />
                  </Button>
                </form>
              )}
              {reading?.status === "awaiting_review" && (
                <div className="grid justify-items-start gap-2 px-5 pb-4 sm:flex sm:items-center sm:gap-4 sm:pl-[80px]">
                  <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                    A IA leu o {readingFlowLabel[reading.flow]}. Confira antes de salvar.
                  </p>
                  <Link href={reviewHref(termId, reading.jobId)} className={cn(buttonVariants({ variant: "outline" }))}>
                    <FileSearch />
                    Revisar
                    <OfFile name={material.originalName} />
                  </Link>
                </div>
              )}
              {reading?.status === "failed" && (
                <div className="grid justify-items-start gap-2 px-5 pb-4 sm:flex sm:items-center sm:gap-4 sm:pl-[80px]">
                  <p className="min-w-0 flex-1 text-sm text-muted-foreground">
                    Leitura do {readingFlowLabel[reading.flow]}: {reading.error ?? "a leitura falhou."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={manualEntryHref(termId, material, reading.flow)}
                      className={cn(buttonVariants({ variant: "outline" }))}
                    >
                      <PencilLine />
                      Cadastrar à mão
                      <OfFile name={material.originalName} />
                    </Link>
                    <form action={retryReadingAction.bind(null, reading.jobId)}>
                      <Button type="submit" variant="outline">
                        <RotateCcw aria-hidden />
                        Tentar de novo
                        <OfFile name={material.originalName} />
                      </Button>
                    </form>
                    {/* Hides the failure from the list; the file stays. */}
                    <form action={dismissReadingAction.bind(null, reading.jobId)}>
                      <Button type="submit" variant="outline">
                        <X aria-hidden />
                        Dispensar
                        <OfFile name={material.originalName} />
                      </Button>
                    </form>
                  </div>
                </div>
              )}
              {flows.length > 0 && (
                <ReadingButtons
                  materialId={material.id}
                  fileName={material.originalName}
                  flows={flows}
                  configured={aiConfigured}
                  noteId={noteId}
                />
              )}
            </li>
          );
        })}
      </ul>
    </ListFocus>
  );
}

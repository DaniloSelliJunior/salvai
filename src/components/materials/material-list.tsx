import { CircleCheck, ExternalLink, FileImage, FileText } from "lucide-react";
import { EmptyState } from "@/components/layout/empty-state";
import { Badge } from "@/components/ui/badge";
import type { Material } from "@/db/materials";
import { formatBytes, formatInstant } from "@/lib/format";

// Materials of a course (or of the term), newest first. Each row opens the
// file in a new tab through GET /api/materials/[id]/file.
export function MaterialList({
  materials,
  empty,
  emptyHint = 'Use o botão "Enviar arquivo" no topo da página.',
}: {
  materials: Material[];
  empty: string;
  emptyHint?: string;
}) {
  if (materials.length === 0) return <EmptyState title={empty} description={emptyHint} />;

  return (
    <ul className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border">
      {materials.map((material) => {
        const isPdf = material.mimeType === "application/pdf";
        const Icon = isPdf ? FileText : FileImage;
        return (
          <li key={material.id} className="border-b-2 border-border last:border-b-0">
            <a
              href={`/api/materials/${material.id}/file`}
              target="_blank"
              rel="noopener"
              className="group flex items-center gap-4 px-5 py-4 outline-none transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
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
              {material.reviewStatus === "confirmed" && (
                <Badge variant="ok" className="px-1.5 sm:px-2.5">
                  <CircleCheck aria-hidden />
                  <span className="sr-only sm:not-sr-only">Confirmado</span>
                </Badge>
              )}
              <ExternalLink className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
              <span className="sr-only">(abre em nova aba)</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

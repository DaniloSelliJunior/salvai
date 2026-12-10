import { CircleCheck, FileImage, FileText, SquareArrowOutUpRight } from "lucide-react";
import { Toni } from "@/components/brand/toni";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { Material } from "@/db/materials";
import { formatBytes, formatInstant } from "@/lib/format";

// Materials of a course (or of the term), newest first. "Abrir" opens the
// file in a new tab through GET /api/materials/[id]/file.
export function MaterialList({ materials, empty }: { materials: Material[]; empty: string }) {
  if (materials.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
          <Toni size={120} />
          <p className="font-medium">{empty}</p>
          <p className="text-sm text-muted-foreground">
            Use o botão &quot;Enviar arquivo&quot; no topo da página.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="py-0">
      <ul className="divide-y">
        {materials.map((material) => {
          const Icon = material.mimeType === "application/pdf" ? FileText : FileImage;
          return (
            <li key={material.id} className="flex items-center gap-4 px-5 py-4">
              <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              <div className="min-w-0 flex-1">
                <a
                  href={`/api/materials/${material.id}/file`}
                  target="_blank"
                  rel="noopener"
                  className="flex items-center gap-1.5 font-medium text-link hover:underline"
                >
                  <span className="truncate">{material.originalName}</span>
                  <SquareArrowOutUpRight className="size-3.5 shrink-0" aria-hidden />
                  <span className="sr-only">(abre em nova aba)</span>
                </a>
                <p className="text-sm text-muted-foreground">
                  {formatBytes(material.sizeBytes)} · enviado em {formatInstant(material.uploadedAt)}
                </p>
              </div>
              {material.reviewStatus === "confirmed" && (
                <Badge variant="ok">
                  <CircleCheck aria-hidden />
                  Confirmado
                </Badge>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

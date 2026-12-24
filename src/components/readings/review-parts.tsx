"use client";

import { useState, useTransition } from "react";
import { Check, CircleCheck, ExternalLink, FileX2, Info, Pencil, TriangleAlert, Wrench } from "lucide-react";
import type { ConfirmFailure } from "@/services/confirm-reading";
import { choiceStyle } from "@/components/forms/choice-style";
import { FieldError } from "@/components/forms/field";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DraftFlag } from "@/domain/draft-flag";
import type { ItemStatus, Resolution } from "@/domain/reading-review";
import { pluralize } from "@/lib/format";
import { cn } from "@/lib/utils";

// Pieces shared by the two review screens (plan and schedule), stage 2,
// step 10. Everything the AI read is shown as plain text (React escapes it):
// never HTML, markdown or a link.

export type ReviewFile = { id: string; name: string; isPdf: boolean };

export const fileUrl = (file: ReviewFile) => `/api/materials/${file.id}/file`;

// The file on the left (about 5/12) and the items on the right (7/12). On a
// phone (and below `lg`), only the "Abrir arquivo" button: the frame would
// not fit, and phone browsers often do not show a PDF inside a page.
export function ReviewLayout({
  file,
  page,
  children,
}: {
  file: ReviewFile;
  page: number | null;
  children: React.ReactNode;
}) {
  const url = fileUrl(file);
  return (
    // grid-cols-1 (minmax(0, 1fr)) keeps a long course name inside the column.
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <aside className="grid gap-3 lg:sticky lg:top-6 lg:col-span-5" aria-label="Arquivo lido">
        <a
          href={page && file.isPdf ? `${url}#page=${page}` : url}
          target="_blank"
          rel="noopener"
          className={cn(buttonVariants({ variant: "outline" }), "justify-self-start")}
        >
          <ExternalLink />
          Abrir arquivo
          <span className="sr-only">(abre em nova aba)</span>
        </a>
        <div className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border bg-muted max-lg:hidden">
          {file.isPdf ? (
            // A new key per page: changing only the #fragment of an iframe
            // does not always move the browser's PDF viewer.
            <iframe
              key={page ?? 0}
              title={`Arquivo: ${file.name}`}
              src={page ? `${url}#page=${page}` : url}
              className="h-[calc(100vh-9rem)] min-h-[480px] w-full bg-surface"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- the file route, not an optimizable image
            <img src={url} alt={`Arquivo enviado: ${file.name}`} className="h-auto w-full bg-surface" />
          )}
        </div>
      </aside>
      <div className="grid min-w-0 grid-cols-1 gap-5 lg:col-span-7">{children}</div>
    </div>
  );
}

// "p. N": on a computer it moves the frame to the page; below `lg`, where
// there is no frame, it opens the file at that page in a new tab. An image
// says "imagem"; a PDF item without a page shows nothing.
export function PageTag({
  file,
  page,
  onShowPage,
}: {
  file: ReviewFile;
  page: number | null;
  onShowPage: (page: number) => void;
}) {
  if (!file.isPdf) return <Badge variant="outline">imagem</Badge>;
  if (!page) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => onShowPage(page)}
        title={`Mostrar a página ${page} do arquivo`}
        className={cn(
          "rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-lg:hidden",
        )}
      >
        <Badge variant="source" className="cursor-pointer hover:underline">
          p. {page}
        </Badge>
      </button>
      <a
        href={`${fileUrl(file)}#page=${page}`}
        target="_blank"
        rel="noopener"
        title={`Abrir o arquivo na página ${page}`}
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden"
      >
        <Badge variant="source">p. {page}</Badge>
      </a>
    </>
  );
}

// Keep what the course has or use what the plan says. Nothing is preselected.
export function ResolutionChoice({
  label,
  sentence,
  keep,
  use,
  resolution,
  stacked = false,
  onChoose,
}: {
  label: string;
  sentence: string;
  keep: string;
  use: string;
  resolution: Resolution | null;
  stacked?: boolean; // long labels, like names
  onChoose: (resolution: Resolution) => void;
}) {
  const options: { value: Resolution; label: string }[] = [
    { value: "keep", label: keep },
    { value: "plan", label: use },
  ];
  return (
    <div className="grid gap-2">
      <p className="text-sm">{sentence} Escolha qual vale:</p>
      <div role="group" aria-label={label} className={cn("grid gap-2 sm:max-w-md", stacked ? "grid-cols-1" : "grid-cols-2")}>
        {options.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={resolution === value}
            onClick={() => onChoose(value)}
            className={choiceStyle(resolution === value, "min-w-0 py-1.5")}
          >
            {resolution === value && <Check className="size-4 shrink-0" aria-hidden />}
            <span className="min-w-0 break-words">{label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// "N itens para conferir" (the "confira isto" yellow) or "Tudo conferido".
export function ReviewStatus({
  pendingCount,
  summary,
  warning,
}: {
  pendingCount: number;
  summary?: string | null;
  warning?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      {pendingCount > 0 ? (
        <Badge variant="uncertain">
          <TriangleAlert aria-hidden />
          {pluralize(pendingCount, "item para conferir", "itens para conferir")}
        </Badge>
      ) : (
        <Badge variant="ok">
          <CircleCheck aria-hidden />
          Tudo conferido
        </Badge>
      )}
      {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
      {warning && (
        // Not blocking: neutral, with icon and text.
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Info className="size-4 shrink-0" aria-hidden />
          {warning}
        </p>
      )}
    </div>
  );
}

// The [!] marks, one line each, in the "confira isto" yellow until the
// student accepts them.
export function FlagList({ flags, accepted, className }: { flags: DraftFlag[]; accepted: boolean; className?: string }) {
  return (
    <ul className={cn("grid gap-1.5", className)} aria-label="Marcas [!] deste item">
      {flags.map((flag) => (
        <li
          key={flag.code + flag.message}
          className={cn(
            "flex items-start gap-2 rounded-[10px] border px-2.5 py-1.5 text-sm",
            accepted ? "border-border text-muted-foreground" : "border-highlight-edge bg-surface",
          )}
        >
          <span className="font-bold" aria-hidden>
            [!]
          </span>
          <span className="min-w-0 break-words">{flag.message}</span>
        </li>
      ))}
    </ul>
  );
}

// One review item: the "incluir" box, the content, the [!] marks and the
// button that opens the form inside the item. Yellow ("confira isto") while
// it still needs the student; dimmed when left out. `settled`: there is
// nothing to do with it (equal to what the course has), so it cannot be
// included.
export function ReviewItem({
  label,
  included,
  onIncludedChange,
  status,
  accepted,
  editing,
  onEdit,
  title,
  tags,
  details,
  error,
  settled = false,
  extra,
  children,
}: {
  label: string;
  included: boolean;
  onIncludedChange: (included: boolean) => void;
  status: ItemStatus;
  accepted: boolean;
  editing: boolean;
  onEdit: () => void;
  title: React.ReactNode;
  tags?: React.ReactNode;
  details: React.ReactNode;
  error?: string;
  settled?: boolean;
  extra?: React.ReactNode; // between the summary and the marks
  children?: React.ReactNode; // the form, when editing
}) {
  const flagged = status.flags.length > 0;
  const acceptedByStudent = flagged && status.acceptable && accepted;
  return (
    <li
      aria-label={label}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)] gap-3 border-b-2 border-border px-4 py-4 last:border-b-0 sm:px-5",
        status.pending && "bg-highlight-soft",
        settled && "bg-muted",
      )}
    >
      <div className="flex items-start gap-3">
        <label className={cn("-m-2.5 flex size-11 shrink-0 items-center justify-center", !settled && "cursor-pointer")}>
          <input
            type="checkbox"
            checked={included && !settled}
            disabled={settled}
            onChange={(event) => onIncludedChange(event.currentTarget.checked)}
            className="size-5 accent-link not-disabled:cursor-pointer"
          />
          <span className="sr-only">Incluir {label}</span>
        </label>
        <div className={cn("grid min-w-0 flex-1 gap-1", !included && !settled && "text-faded")}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 font-semibold break-words">{title}</span>
            {tags}
          </div>
          <div className={cn("text-sm", (included || settled) && "text-muted-foreground")}>{details}</div>
          {settled ? (
            <p className="text-sm font-semibold">Nada a fazer.</p>
          ) : (
            !included && <p className="text-sm font-semibold text-foreground">Fora da confirmação.</p>
          )}
        </div>
        {!editing && (
          <Button
            variant="outline"
            className="shrink-0"
            onClick={onEdit}
            aria-label={`${status.pending ? "Corrigir" : "Editar"} ${label}`}
          >
            {status.pending ? <Wrench aria-hidden /> : <Pencil aria-hidden />}
            {/* "Editar" is only the pencil on a phone; "Corrigir" keeps its word. */}
            <span className={cn(!status.pending && "max-sm:sr-only")}>{status.pending ? "Corrigir" : "Editar"}</span>
          </Button>
        )}
      </div>

      {extra && <div className="sm:pl-[44px]">{extra}</div>}
      {flagged && included && (
        <FlagList flags={status.flags} accepted={acceptedByStudent} className="sm:pl-[44px]" />
      )}
      {acceptedByStudent && (
        <Badge variant="ok" className="sm:ml-[44px]">
          <CircleCheck aria-hidden />
          Conferido por você
        </Badge>
      )}
      {error && (
        <div className="sm:pl-[44px]">
          <FieldError id={`item-error-${label}`} message={error} />
        </div>
      )}
      {children && <div className="sm:pl-[44px]">{children}</div>}
    </li>
  );
}

// Buttons of the form inside an item. "Está certo assim" only when every
// mark is of an optional value (no date, no weight...); the schedule has
// none of those.
export function CorrectionButtons({
  canAccept,
  onAccept,
  onDiscard,
  onCancel,
}: {
  canAccept: boolean;
  onAccept: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      <Button type="submit">Salvar correção</Button>
      {canAccept && (
        <Button type="button" variant="outline" onClick={onAccept}>
          <CircleCheck aria-hidden />
          Está certo assim
        </Button>
      )}
      <Button type="button" variant="outline" onClick={onDiscard}>
        <FileX2 aria-hidden />
        Descartar item
      </Button>
      <Button type="button" variant="outline" onClick={onCancel}>
        Cancelar
      </Button>
    </div>
  );
}

const FAILURE_MESSAGE: Record<Exclude<ConfirmFailure["reason"], "invalid">, string> = {
  not_found: "Esta leitura não foi encontrada. Volte para a lista de arquivos.",
  not_awaiting: "Esta leitura já foi confirmada ou descartada. Recarregue a página.",
};

export function failureMessage(failure: ConfirmFailure): string | null {
  if (failure.reason === "invalid") {
    if (failure.form) return failure.form;
    const count = Object.keys(failure.items).length;
    return `${pluralize(count, "item não pôde", "itens não puderam")} ser salvos. Veja as mensagens nos itens.`;
  }
  return FAILURE_MESSAGE[failure.reason];
}

// "Confirmar N itens" and "Descartar leitura". While something blocks, the
// button stays focusable with aria-disabled, and the text next to it says
// why (a plain `disabled` would hide the reason from the keyboard).
export function ConfirmBar({
  label,
  blockedReason,
  error,
  onConfirm,
  onDiscard,
}: {
  label: string;
  blockedReason: string | null;
  error: string | null;
  onConfirm: () => Promise<void>;
  onDiscard: () => Promise<string | null>;
}) {
  const [pending, startTransition] = useTransition();
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardError, setDiscardError] = useState<string | null>(null);
  const blocked = blockedReason !== null;

  return (
    <div className="grid gap-3 rounded-[20px] border-2 border-b-[5px] border-border px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          aria-disabled={blocked || pending ? true : undefined}
          aria-describedby={blocked ? "confirm-blocked" : undefined}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
          onClick={() => {
            if (blocked || pending) return;
            startTransition(onConfirm);
          }}
        >
          <CircleCheck aria-hidden />
          {pending ? "Confirmando…" : label}
        </Button>
        <AlertDialog
          open={discardOpen}
          onOpenChange={(next) => {
            setDiscardOpen(next);
            setDiscardError(null);
          }}
        >
          <AlertDialogTrigger render={<Button variant="outline" />}>
            <FileX2 aria-hidden />
            Descartar leitura
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Descartar a leitura?</AlertDialogTitle>
              <AlertDialogDescription>
                Nada do que a IA leu será salvo. O arquivo continua na lista, e você pode cadastrar à mão.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <FieldError id="discard-error" message={discardError ?? undefined} />
            <AlertDialogFooter>
              <AlertDialogCancel>Voltar à revisão</AlertDialogCancel>
              <AlertDialogAction
                variant="outline"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    setDiscardError(await onDiscard());
                  })
                }
              >
                <FileX2 aria-hidden />
                Descartar leitura
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {blocked && (
        <p id="confirm-blocked" className="text-sm text-muted-foreground">
          {blockedReason}
        </p>
      )}
      <FieldError id="confirm-error" message={error ?? undefined} />
    </div>
  );
}

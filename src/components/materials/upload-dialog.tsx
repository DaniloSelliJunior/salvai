"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload, UploadCloud, X } from "lucide-react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatBytes, formatInstant } from "@/lib/format";
import { cn } from "@/lib/utils";

// Select needs a string; this one means "no course, a file of the term".
const TERM_WIDE = "term";

type Duplicate = {
  originalName: string;
  uploadedAt: string;
  termName: string;
  courseName: string | null;
};

// The yellow "Enviar arquivo" button and its dialog. Sends the file to
// POST /api/materials; a 409 (same file already sent) asks before resending
// with allowDuplicate=true.
export function UploadDialog({
  termId,
  courses,
  defaultCourseId,
}: {
  termId: string;
  courses: { id: string; name: string }[];
  defaultCourseId?: string;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState(defaultCourseId ?? TERM_WIDE);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [duplicate, setDuplicate] = useState<Duplicate>();
  const [chosen, setChosen] = useState<File>();
  const [dragging, setDragging] = useState(false);

  // The hidden <input type="file"> stays the single source of the file, so
  // choosing by click and by dropping work the same way.
  function choose(files: FileList | null) {
    const file = files?.[0];
    if (fileInput.current && files) fileInput.current.files = files;
    setChosen(file);
    setError(undefined);
  }

  function clearFile() {
    if (fileInput.current) fileInput.current.value = "";
    setChosen(undefined);
  }

  const items = [
    { value: TERM_WIDE, label: "Arquivo do semestre (sem disciplina)" },
    ...courses.map((c) => ({ value: c.id, label: c.name })),
  ];

  async function send(allowDuplicate: boolean) {
    const file = fileInput.current?.files?.[0];
    if (!file) {
      setError("Escolha um arquivo.");
      return;
    }
    const body = new FormData();
    body.set("file", file);
    body.set("termId", termId);
    if (courseId !== TERM_WIDE) body.set("courseId", courseId);
    if (allowDuplicate) body.set("allowDuplicate", "true");

    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/materials", { method: "POST", body });
      if (response.ok) {
        setDuplicate(undefined);
        setOpen(false);
        router.refresh();
        return;
      }
      const data = await response.json().catch(() => null);
      if (response.status === 409 && data?.duplicate) {
        setDuplicate(data.duplicate);
        return;
      }
      setError(data?.error?.message ?? "Não foi possível enviar o arquivo.");
    } catch {
      setError("Sem conexão com o app. Ele está rodando?");
    } finally {
      setPending(false);
    }
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      setError(undefined);
      setChosen(undefined);
      setCourseId(defaultCourseId ?? TERM_WIDE);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger render={<Button />}>
          <Upload />
          Enviar arquivo
        </DialogTrigger>
        <DialogContent>
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void send(false);
            }}
          >
            <DialogHeader>
              <DialogTitle>Enviar arquivo</DialogTitle>
              <DialogDescription>
                {courseId === TERM_WIDE
                  ? "O arquivo fica guardado no semestre e abre quando você quiser."
                  : "O arquivo fica guardado na disciplina e abre quando você quiser."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-2">
              <Label htmlFor="upload-course">Disciplina</Label>
              <Select items={items} value={courseId} onValueChange={(v) => setCourseId(String(v))}>
                <SelectTrigger id="upload-course" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="upload-file">Arquivo</Label>
              <input
                id="upload-file"
                ref={fileInput}
                type="file"
                className="sr-only"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "upload-error" : undefined}
                onChange={(event) => choose(event.currentTarget.files)}
              />
              {chosen ? (
                <div
                  className={cn(
                    "flex items-center gap-3 rounded-[16px] border-2 border-border p-3",
                    error && "border-destructive",
                  )}
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-muted text-muted-foreground">
                    <FileText className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{chosen.name}</span>
                    <span className="block text-sm text-muted-foreground tabular-nums">
                      {formatBytes(chosen.size)}
                    </span>
                  </span>
                  <Button type="button" variant="ghost" size="icon-sm" onClick={clearFile}>
                    <X />
                    <span className="sr-only">Trocar arquivo</span>
                  </Button>
                </div>
              ) : (
                <label
                  htmlFor="upload-file"
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    choose(event.dataTransfer.files);
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-2 rounded-[16px] border-2 border-dashed border-border-strong px-4 py-8 text-center transition-colors hover:bg-muted",
                    dragging && "border-link-edge bg-link-soft",
                    error && "border-destructive",
                  )}
                >
                  <UploadCloud className="size-8 text-muted-foreground" aria-hidden />
                  <span className="font-display text-[15px] font-bold">
                    Arraste o arquivo aqui ou clique para escolher
                  </span>
                  <span className="text-sm text-muted-foreground">
                    PDF ou imagem (JPEG, PNG ou WebP), até 20 MB
                  </span>
                </label>
              )}
              <FieldError id="upload-error" message={error} />
            </div>

            <DialogFooter>
              <Button type="submit" disabled={pending} className="w-full sm:w-auto">
                <Upload />
                {pending ? "Enviando…" : "Enviar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!duplicate} onOpenChange={(next) => !next && setDuplicate(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Este arquivo já foi enviado</AlertDialogTitle>
            <AlertDialogDescription>
              {duplicate &&
                `"${duplicate.originalName}" já está em ${
                  duplicate.courseName ?? "arquivos do semestre"
                } (${duplicate.termName}), enviado em ${formatInstant(new Date(duplicate.uploadedAt))}. Enviar mesmo assim?`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Não enviar</AlertDialogCancel>
            <AlertDialogAction variant="outline" disabled={pending} onClick={() => void send(true)}>
              Enviar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

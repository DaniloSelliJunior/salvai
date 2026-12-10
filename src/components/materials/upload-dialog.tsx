"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatInstant } from "@/lib/format";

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
              <DialogDescription>PDF ou imagem (JPEG, PNG ou WebP), até 20 MB.</DialogDescription>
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
              <Input
                id="upload-file"
                ref={fileInput}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "upload-error" : undefined}
                onChange={() => setError(undefined)}
              />
              <FieldError id="upload-error" message={error} />
            </div>

            <DialogFooter>
              <Button type="submit" disabled={pending}>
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

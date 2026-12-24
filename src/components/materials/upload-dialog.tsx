"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Upload, UploadCloud, X } from "lucide-react";
import { AiPrivacyDialog } from "@/components/forms/ai-privacy-dialog";
import { FieldError } from "@/components/forms/field";
import { leaveUnlessUnsaved } from "@/components/forms/unsaved-guard";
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
import { AI_MAX_FILE_BYTES } from "@/domain/ai-reading";
import { TERM_WIDE, TERM_WIDE_LABEL } from "@/domain/material-place";
import { formatBytes, formatInstant } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ReadingChoice, type ReadingChoiceValue, ReadingOff } from "./reading-choice";

// Where to go after a 201: the reading screen when the upload created a
// reading (stage 2, step 11), nowhere otherwise.
export function afterUploadHref(termId: string, data: unknown): string | null {
  const jobId = (data as { aiJob?: { id?: unknown } | null } | null)?.aiJob?.id;
  return typeof jobId === "string" ? `/terms/${termId}/readings/${jobId}` : null;
}

type Duplicate = {
  originalName: string;
  uploadedAt: string;
  termName: string;
  courseName: string | null;
};

type SendOptions = { allowDuplicate: boolean; acceptAiPrivacy: boolean };

const submitLabel: Record<ReadingChoiceValue, string> = {
  none: "Enviar",
  schedule: "Enviar e ler horário",
  syllabus: "Enviar e ler plano",
};

// The "Enviar arquivo" button and its dialog. Sends the file to
// POST /api/materials, optionally asking for an AI reading ("Ler horário",
// "Ler plano"). The server decides what to ask, and the dialog resends with
// the answer: 409 ai_privacy_required shows the privacy notice (first
// reading only) and resends with acceptAiPrivacy=true; 409 duplicate asks
// before resending with allowDuplicate=true. Each resend keeps the earlier
// answers. Without an AI provider the dialog says so before anything is sent,
// and only stores the file.
export function UploadDialog({
  termId,
  courses,
  aiConfigured,
  defaultCourseId,
  defaultFlow = "none",
  label = "Enviar arquivo",
  variant = "default",
}: {
  termId: string;
  courses: { id: string; name: string }[];
  aiConfigured: boolean;
  defaultCourseId?: string;
  defaultFlow?: ReadingChoiceValue; // chosen when it opens
  label?: string; // of the button and of the dialog
  variant?: "default" | "outline";
}) {
  const initialFlow = aiConfigured ? defaultFlow : "none";
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState(defaultCourseId ?? TERM_WIDE);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [duplicate, setDuplicate] = useState<Duplicate>();
  const [chosen, setChosen] = useState<File>();
  const [dragging, setDragging] = useState(false);
  const [flow, setFlow] = useState<ReadingChoiceValue>(initialFlow);
  const [askPrivacy, setAskPrivacy] = useState(false);
  const [answers, setAnswers] = useState<SendOptions>({ allowDuplicate: false, acceptAiPrivacy: false });

  // The hidden <input type="file"> stays the single source of the file, so
  // choosing by click and by dropping work the same way.
  function choose(files: FileList | null) {
    const file = files?.[0];
    if (fileInput.current && files) fileInput.current.files = files;
    setChosen(file);
    setError(undefined);
    if (file && file.size > AI_MAX_FILE_BYTES) setFlow("none");
  }

  function clearFile() {
    if (fileInput.current) fileInput.current.value = "";
    setChosen(undefined);
  }

  const items = [
    { value: TERM_WIDE, label: TERM_WIDE_LABEL },
    ...courses.map((c) => ({ value: c.id, label: c.name })),
  ];

  async function send(options: SendOptions) {
    const file = fileInput.current?.files?.[0];
    if (!file) {
      setError("Escolha um arquivo.");
      return;
    }
    const body = new FormData();
    body.set("file", file);
    body.set("termId", termId);
    if (courseId !== TERM_WIDE) body.set("courseId", courseId);
    if (options.allowDuplicate) body.set("allowDuplicate", "true");
    if (flow !== "none") body.set("aiFlow", flow);
    if (options.acceptAiPrivacy) body.set("acceptAiPrivacy", "true");
    setAnswers(options);

    setPending(true);
    setError(undefined);
    try {
      const response = await fetch("/api/materials", { method: "POST", body });
      if (response.ok) {
        setDuplicate(undefined);
        setAskPrivacy(false);
        setOpen(false);
        // With a reading, straight to its screen (waiting, then the review);
        // "Só guardar" stays where it is.
        const next = afterUploadHref(termId, await response.json().catch(() => null));
        if (next) leaveUnlessUnsaved(() => router.push(next));
        else router.refresh();
        return;
      }
      const data = await response.json().catch(() => null);
      if (response.status === 409 && data?.error?.code === "ai_privacy_required") {
        setDuplicate(undefined);
        setAskPrivacy(true);
        return;
      }
      if (response.status === 409 && data?.duplicate) {
        setAskPrivacy(false);
        setDuplicate(data.duplicate);
        return;
      }
      // Any other refusal shows in the upload dialog, behind the questions.
      setAskPrivacy(false);
      setDuplicate(undefined);
      setError(data?.error?.message ?? "Não foi possível enviar o arquivo.");
    } catch {
      setAskPrivacy(false);
      setDuplicate(undefined);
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
      setFlow(initialFlow);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogTrigger render={<Button variant={variant} />}>
          <Upload />
          {label}
        </DialogTrigger>
        {/* grid-cols-1 (minmax(0, 1fr)) here and below: a long course or file
            name is cut inside the column instead of widening it. */}
        <DialogContent className="grid-cols-1">
          <form
            className="grid grid-cols-1 gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void send({ allowDuplicate: false, acceptAiPrivacy: false });
            }}
          >
            <DialogHeader>
              <DialogTitle>{label}</DialogTitle>
              <DialogDescription>
                {courseId === TERM_WIDE
                  ? "O arquivo fica guardado no semestre e abre quando você quiser."
                  : "O arquivo fica guardado na disciplina e abre quando você quiser."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 gap-2">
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

            <div className="grid grid-cols-1 gap-2">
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

            {aiConfigured ? (
              <ReadingChoice value={flow} onChange={setFlow} fileSize={chosen?.size} />
            ) : (
              <ReadingOff />
            )}

            <DialogFooter>
              <Button type="submit" disabled={pending} className="w-full sm:w-auto">
                <Upload />
                {pending ? "Enviando…" : aiConfigured ? submitLabel[flow] : "Só guardar o arquivo"}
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
            <AlertDialogAction
              variant="outline"
              disabled={pending}
              onClick={() => void send({ ...answers, allowDuplicate: true })}
            >
              Enviar mesmo assim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Before the first reading. Accepting is saved with it, on the server. */}
      <AiPrivacyDialog
        open={askPrivacy}
        sends="file"
        pending={pending}
        onCancel={() => setAskPrivacy(false)}
        onAccept={() => void send({ ...answers, acceptAiPrivacy: true })}
      />
    </>
  );
}

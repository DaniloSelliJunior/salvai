import Link from "next/link";
import { ArrowLeft, Clock, LoaderCircle, PencilLine, RotateCcw, TriangleAlert, X } from "lucide-react";
import { dismissReadingAction, retryReadingAction } from "@/actions/readings";
import { manualEntryHref } from "@/components/materials/material-list";
import { ReadingAutoRefresh } from "@/components/materials/reading-auto-refresh";
import { Button, buttonVariants } from "@/components/ui/button";
import { type ReadingFlow, type ReadingWait, aboutText } from "@/domain/ai-reading";
import { cn } from "@/lib/utils";

// The reading screen while there is nothing to review (stage 2, step 11):
// reading, waiting for a new attempt, or failed. Same card with a step as the
// rest of the app; on a phone the buttons stack. The file name is text.

type Back = { href: string; label: string };

const actionsClass = "grid gap-2 sm:flex sm:flex-wrap sm:items-center";
const fullOnPhone = "w-full sm:w-auto";

function BackLink({ back }: { back: Back }) {
  return (
    <Link href={back.href} className={cn(buttonVariants({ variant: "outline" }), fullOnPhone)}>
      <ArrowLeft />
      {back.label}
    </Link>
  );
}

// Reading now, or waiting for the next attempt. Refreshes every 3 s while it
// shows: when the state changes, the page renders something else and the
// refresh stops with it.
export function ReadingWaitCard({ fileName, wait, back }: { fileName: string; wait: ReadingWait; back: Back }) {
  const waiting = wait.kind === "waiting";
  return (
    <section
      aria-live="polite"
      className="grid gap-4 rounded-[20px] border-2 border-b-[5px] border-link-edge bg-link-soft px-5 py-6 sm:px-6"
    >
      <ReadingAutoRefresh active />
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-surface text-link">
          {waiting ? (
            <Clock className="size-6" aria-hidden />
          ) : (
            <LoaderCircle className="size-6 motion-safe:animate-spin" aria-hidden />
          )}
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 className="text-lg font-extrabold">
            {waiting ? (wait.rateLimit ? "Esperando o limite da IA" : "Esperando para tentar de novo") : "Lendo o arquivo…"}
          </h2>
          <p className="font-semibold break-words">{fileName}</p>
          <p className="text-[15px] text-muted-foreground">
            {waiting
              ? `Nova tentativa em cerca de ${aboutText(wait.inMs)} (tentativa ${wait.attempt} de ${wait.maxAttempts}).`
              : "Costuma levar menos de 1 minuto."}
          </p>
        </div>
      </div>
      <p className="text-[15px]">
        Você pode sair: a leitura continua em segundo plano e a etiqueta “Para revisar” aparece na lista de arquivos.
      </p>
      <div className={actionsClass}>
        <BackLink back={back} />
      </div>
    </section>
  );
}

// "Falhou": the fixed message, what was kept, and the three ways out.
export function ReadingFailedCard({
  jobId,
  termId,
  courseId,
  flow,
  fileName,
  message,
}: {
  jobId: string;
  termId: string;
  courseId: string | null;
  flow: ReadingFlow;
  fileName: string;
  message: string;
}) {
  return (
    <section className="grid gap-4 rounded-[20px] border-2 border-b-[5px] border-border px-5 py-6 sm:px-6">
      <div className="flex items-start gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-risk-soft text-risk">
          <TriangleAlert className="size-6" aria-hidden />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 className="text-lg font-extrabold">Não foi possível ler o arquivo</h2>
          <p className="font-semibold break-words">{fileName}</p>
          <p className="text-[15px] text-risk">{message}</p>
        </div>
      </div>
      <p className="text-[15px]">Nada foi salvo. O arquivo continua guardado e você pode cadastrar à mão.</p>
      <div className={actionsClass}>
        <Link href={manualEntryHref(termId, { courseId }, flow)} className={cn(buttonVariants({ variant: "outline" }), fullOnPhone)}>
          <PencilLine />
          Cadastrar à mão
        </Link>
        <form action={retryReadingAction.bind(null, jobId)}>
          <Button type="submit" variant="outline" className={fullOnPhone}>
            <RotateCcw aria-hidden />
            Tentar de novo
          </Button>
        </form>
        <form action={dismissReadingAction.bind(null, jobId)}>
          <Button type="submit" variant="ghost" className={cn(fullOnPhone, "text-muted-foreground")}>
            <X aria-hidden />
            Dispensar
          </Button>
        </form>
      </div>
    </section>
  );
}

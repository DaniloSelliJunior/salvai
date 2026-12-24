import Link from "next/link";
import { ArrowLeft, Clock, LoaderCircle, PencilLine, RotateCcw, TriangleAlert, X } from "lucide-react";
import { cancelReadingAction, dismissReadingAction, retryReadingAction } from "@/actions/readings";
import { manualEntryHref } from "@/components/materials/material-list";
import { ReadingAutoRefresh } from "@/components/materials/reading-auto-refresh";
import { Toni } from "@/components/brand/toni";
import { Button, buttonVariants } from "@/components/ui/button";
import { type ReadingFlow, type ReadingWait, aboutText } from "@/domain/ai-reading";
import { cn } from "@/lib/utils";

// The reading screen while there is nothing to review (stage 2, step 11):
// reading, waiting for a new attempt, or failed. Same card with a step as the
// rest of the app; on a phone the buttons stack. The file name is text.
// Toni (decorative, the text says it all): "jaleco" reading, "suando" waiting
// for the limit, "tonto" failed; on a phone above the text, smaller.

// The card's top: icon and texts, with Toni at the right (on top on a phone).
function CardTop({ children, toni }: { children: React.ReactNode; toni: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="order-last flex min-w-0 flex-1 items-start gap-4 sm:order-none">{children}</div>
      <div className="self-center">{toni}</div>
    </div>
  );
}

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
export function ReadingWaitCard({
  jobId,
  fileName,
  wait,
  back,
}: {
  jobId: string;
  fileName: string;
  wait: ReadingWait;
  back: Back;
}) {
  const waiting = wait.kind === "waiting";
  return (
    <section
      aria-live="polite"
      className="grid gap-4 rounded-[20px] border-2 border-b-[5px] border-link-edge bg-link-soft px-5 py-6 sm:px-6"
    >
      <ReadingAutoRefresh active />
      <CardTop toni={<Toni pose={waiting ? "suando" : "jaleco"} size={150} phoneSize={110} />}>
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
      </CardTop>
      <p className="text-[15px]">
        Você pode sair: a leitura continua em segundo plano e a etiqueta “Para revisar” aparece na lista de arquivos.
      </p>
      <div className={actionsClass}>
        <BackLink back={back} />
        {/* No second step: the file stays, and it can be read again. */}
        <form action={cancelReadingAction.bind(null, jobId, true)}>
          <Button type="submit" variant="destructive" className={fullOnPhone}>
            <X aria-hidden />
            Cancelar leitura
          </Button>
        </form>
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
      <CardTop toni={<Toni pose="tonto" size={230} phoneSize={180} />}>
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-risk-soft text-risk">
          <TriangleAlert className="size-6" aria-hidden />
        </span>
        <div className="grid min-w-0 gap-1">
          <h2 className="text-lg font-extrabold">Não foi possível ler o arquivo</h2>
          <p className="font-semibold break-words">{fileName}</p>
          <p className="text-[15px] text-risk">{message}</p>
        </div>
      </CardTop>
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
          <Button type="submit" variant="outline" className={fullOnPhone}>
            <X aria-hidden />
            Dispensar
          </Button>
        </form>
      </div>
    </section>
  );
}

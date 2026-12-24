"use client";

import { useState, useTransition } from "react";
import { CalendarClock, ClipboardList } from "lucide-react";
import { readMaterialAction } from "@/actions/readings";
import { AiPrivacyDialog } from "@/components/forms/ai-privacy-dialog";
import { FieldError } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import type { ReadingFlow } from "@/domain/ai-reading";

const readings: Record<ReadingFlow, { label: string; Icon: typeof ClipboardList }> = {
  syllabus: { label: "Ler plano", Icon: ClipboardList },
  schedule: { label: "Ler horário", Icon: CalendarClock },
};

// "Ler plano" and "Ler horário" on a stored file. The server answers with the
// privacy notice before the first reading ever, and opens the reading screen
// when it is queued. Without an AI provider the buttons stay focusable, off,
// and point to `noteId`, the sentence of the list that says why.
export function ReadingButtons({
  materialId,
  fileName,
  flows,
  configured,
  noteId,
}: {
  materialId: string;
  fileName: string;
  flows: ReadingFlow[];
  configured: boolean;
  noteId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [asked, setAsked] = useState<ReadingFlow | null>(null); // the notice is open for it
  const [error, setError] = useState<string>();

  function read(flow: ReadingFlow, acceptPrivacy: boolean) {
    startTransition(async () => {
      setError(undefined);
      const answer = await readMaterialAction(materialId, flow, acceptPrivacy);
      setAsked(answer.privacyRequired ? flow : null);
      setError(answer.message);
    });
  }

  return (
    <div className="grid justify-items-start gap-2 px-5 pb-4 sm:pl-[80px]">
      <div className="flex flex-wrap gap-2">
        {flows.map((flow) => {
          const { label, Icon } = readings[flow];
          return (
            <Button
              key={flow}
              type="button"
              variant="outline"
              // Not `disabled`: the button keeps the focus while the server
              // answers, and gets it back when the notice closes.
              aria-disabled={!configured || pending ? true : undefined}
              aria-describedby={noteId}
              onClick={() => configured && !pending && read(flow, false)}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            >
              <Icon aria-hidden />
              {label}
              <span className="sr-only"> de {fileName}</span>
            </Button>
          );
        })}
      </div>
      <FieldError id={`reading-error-${materialId}`} message={error} />
      <AiPrivacyDialog
        open={asked !== null}
        sends="file"
        pending={pending}
        onCancel={() => setAsked(null)}
        onAccept={() => asked && read(asked, true)}
      />
    </div>
  );
}

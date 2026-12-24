"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { markLessonsAttendedAction } from "@/actions/attendance";
import { FieldError } from "@/components/forms/field";
import { problemOf } from "@/components/grades/lesson-marks";
import { Button } from "@/components/ui/button";
import { pluralize } from "@/lib/format";

// The lessons before today without a mark, all marked "Fui" in one click
// (docs/especificacao.md, section 7.6). `lessonIds` are the ones on screen: the server
// marks those and no other. Stays mounted once they are marked, to say what
// happened where the button was.
export function MarkAllAttended({ courseId, lessonIds }: { courseId: string; lessonIds: string[] }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [marked, setMarked] = useState(0);
  const notice = useRef<HTMLParagraphElement>(null);
  const count = lessonIds.length;

  // The button that had the focus is gone, once the new list arrives.
  const done = count === 0 && marked > 0;
  useEffect(() => {
    if (done) notice.current?.focus();
  }, [done]);

  function markAll() {
    if (pending) return;
    startTransition(async () => {
      const problem = await problemOf(markLessonsAttendedAction(courseId, lessonIds));
      setError(problem);
      if (problem === undefined) setMarked(count);
    });
  }

  if (count === 0)
    return (
      done && (
        <p ref={notice} tabIndex={-1} role="status" className="text-[15px] outline-none">
          {pluralize(marked, "aula marcada", "aulas marcadas")} como Fui. Corrija as exceções na lista.
        </p>
      )
    );
  return (
    <div className="grid gap-3 rounded-[16px] border-2 border-border bg-muted px-4 py-3">
      <div className="grid justify-items-start gap-3 sm:flex sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">{pluralize(count, "aula", "aulas")} sem marca</p>
          <p className="text-sm text-muted-foreground">Falta marcar · depois você corrige as exceções</p>
        </div>
        <Button type="button" variant="outline" aria-disabled={pending || undefined} onClick={markAll}>
          <Check aria-hidden />
          {count === 1 ? "Marcar como Fui" : `Marcar as ${count} como Fui`}
        </Button>
      </div>
      <FieldError id="mark-all-error" message={error} />
    </div>
  );
}

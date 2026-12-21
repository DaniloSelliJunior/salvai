"use client";

import { useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { setLessonHoursAction } from "@/actions/attendance";
import { FieldError } from "@/components/forms/field";
import { HoursForm } from "@/components/grades/hours-form";
import { LESSON_LINK, MarkButtons, PartialHours, problemOf, useLessonMark } from "@/components/grades/lesson-marks";
import { Badge } from "@/components/ui/badge";
import { LESSON_TOO_LONG_MESSAGE, MAX_LESSON_HOURS, parseWholeHours } from "@/domain/attendance";
import type { LessonRow } from "@/domain/attendance-view";
import { cn } from "@/lib/utils";

// One lesson of the course. `canMark`: until today; a future lesson only
// shows its date and hours.
export function LessonItem({ lesson, canMark }: { lesson: LessonRow; canMark: boolean }) {
  const [hoursOpen, setHoursOpen] = useState(false);
  const hoursButton = useRef<HTMLButtonElement>(null);
  const state = useLessonMark(lesson, () => setHoursOpen(false));
  const { mark, setPartialOpen, error, saved, setSaved } = state;

  // The form that closes had the focus: give it back to what opened it.
  function closeHours() {
    setHoursOpen(false);
    hoursButton.current?.focus();
  }

  const { name, hours, slotHours } = lesson;
  return (
    <li className="grid gap-3 border-t-2 border-border py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 lg:flex-nowrap">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            {lesson.dayMonth}, {lesson.weekday}
            {canMark && mark === null && <Badge variant="uncertain">Falta marcar</Badge>}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground tabular-nums">
            <span>
              {lesson.time} · {hours} h{lesson.corrected && ` (no horário: ${slotHours} h)`}
            </span>
            <button
              ref={hoursButton}
              type="button"
              className={LESSON_LINK}
              aria-label={`Editar horas da aula de ${name}`}
              aria-expanded={hoursOpen}
              onClick={() => {
                setPartialOpen(false);
                setHoursOpen(!hoursOpen);
              }}
            >
              <Pencil className="size-3.5" aria-hidden />
              Editar horas
            </button>
          </p>
        </div>
        {canMark && <MarkButtons lesson={lesson} state={state} />}
      </div>

      <PartialHours lesson={lesson} state={state} />
      {hoursOpen && (
        <HoursForm
          label={`Horas da aula de ${lesson.dayMonth}`}
          hint={`No horário, a aula tem ${slotHours} h. Campo vazio usa essa duração.`}
          initial={String(hours)}
          read={(text) =>
            text.trim() === "" ? { ok: true, hours: null } : parseWholeHours(text, MAX_LESSON_HOURS, LESSON_TOO_LONG_MESSAGE)
          }
          onCancel={() => closeHours()}
          onSave={async (value) => {
            // Typing the length of the schedule is not a correction.
            const problem = await problemOf(setLessonHoursAction(lesson.id, value === slotHours ? null : value));
            if (problem === undefined) {
              closeHours();
              setSaved("Horas salvas.");
            }
            return problem;
          }}
        >
          {(save) =>
            lesson.corrected && (
              <button type="button" className={cn(LESSON_LINK, "px-2")} onClick={() => save(null)}>
                Voltar para {slotHours} h
              </button>
            )
          }
        </HoursForm>
      )}
      <FieldError id={`lesson-error-${lesson.id}`} message={error} />
      <span role="status" className="sr-only">
        {saved}
      </span>
    </li>
  );
}

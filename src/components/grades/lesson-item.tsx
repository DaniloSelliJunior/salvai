"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { setLessonHoursAction, setLessonMarkAction } from "@/actions/attendance";
import type { FormState } from "@/actions/form-state";
import { FieldError } from "@/components/forms/field";
import { HoursForm } from "@/components/grades/hours-form";
import { Badge } from "@/components/ui/badge";
import {
  LESSON_TOO_LONG_MESSAGE,
  MAX_LESSON_HOURS,
  type MarkedLesson,
  parseWholeHours,
  tooManyHoursMessage,
} from "@/domain/attendance";
import type { LessonRow } from "@/domain/attendance-view";
import { cn } from "@/lib/utils";

type Mark = NonNullable<MarkedLesson["mark"]>;

const MARKS: { mark: Mark; text: string; name: (lesson: string) => string }[] = [
  { mark: "attended", text: "Fui", name: (lesson) => `Marcar presença em ${lesson}` },
  { mark: "absent", text: "Faltei", name: (lesson) => `Marcar falta em ${lesson}` },
  { mark: "partial", text: "Faltei parte", name: (lesson) => `Marcar falta em parte da aula de ${lesson}` },
  { mark: "no_class", text: "Não teve aula", name: (lesson) => `Marcar que não teve aula em ${lesson}` },
];

const LINK =
  "inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

const FAILED = "Não foi possível salvar. Tente de novo.";
const problemOf = (action: Promise<FormState>) =>
  action.then(
    ({ done, errors }) => (done ? undefined : (errors.hours ?? errors.form ?? FAILED)),
    () => FAILED,
  );

// One lesson of the course. `canMark`: until today; a future lesson only
// shows its date and hours. Each mark is saved on the click, and clicking the
// current one again clears it.
export function LessonItem({ lesson, canMark }: { lesson: LessonRow; canMark: boolean }) {
  const [mark, showMark] = useOptimistic(lesson.mark);
  const [open, setOpen] = useState<"partial" | "hours" | null>(null);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState("");
  const partialButton = useRef<HTMLButtonElement>(null);
  const hoursButton = useRef<HTMLButtonElement>(null);

  // The form that closes had the focus: give it back to what opened it.
  function close(from: "partial" | "hours") {
    setOpen(null);
    (from === "partial" ? partialButton : hoursButton).current?.focus();
  }

  function saveMark(next: Mark | null) {
    setOpen(null);
    setError(undefined);
    setSaved("");
    startTransition(async () => {
      showMark(next);
      const problem = await problemOf(setLessonMarkAction(lesson.id, next));
      setError(problem);
      setSaved(problem ? "" : next === null ? "Marca removida." : "Marca salva.");
    });
  }

  function clickMark(clicked: Mark) {
    if (clicked === mark) return saveMark(null);
    if (clicked !== "partial") return saveMark(clicked);
    setError(undefined);
    setOpen(open === "partial" ? null : "partial");
  }

  const { name, hours, slotHours, absenceHours } = lesson;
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
              className={LINK}
              aria-label={`Editar horas da aula de ${name}`}
              aria-expanded={open === "hours"}
              onClick={() => setOpen(open === "hours" ? null : "hours")}
            >
              <Pencil className="size-3.5" aria-hidden />
              Editar horas
            </button>
          </p>
        </div>
        {canMark && (
          <div
            role="group"
            aria-label={`Presença em ${name}`}
            className="grid w-full shrink-0 grid-cols-2 gap-2 sm:w-auto sm:grid-cols-[repeat(4,8.5rem)]"
          >
            {MARKS.map((option) => {
              const pressed = option.mark === mark;
              return (
                <button
                  key={option.mark}
                  ref={option.mark === "partial" ? partialButton : undefined}
                  type="button"
                  aria-label={option.name(name)}
                  aria-pressed={pressed}
                  aria-expanded={option.mark === "partial" ? open === "partial" : undefined}
                  onClick={() => clickMark(option.mark)}
                  className={cn(
                    "inline-flex h-11 items-center justify-center gap-1.5 rounded-[14px] border-2 border-b-4 px-2 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 active:translate-y-0.5 active:border-b-2",
                    pressed
                      ? "border-link border-b-link bg-link-soft text-link"
                      : "border-border-strong border-b-control-edge bg-background text-foreground hover:bg-muted",
                  )}
                >
                  {pressed && <Check className="size-4 shrink-0" aria-hidden />}
                  {option.text}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {mark === "partial" && absenceHours !== null && open !== "partial" && (
        <p className="flex flex-wrap items-center gap-x-3 text-sm lg:justify-end">
          <span>
            Faltou {absenceHours} h de {hours} h.
          </span>
          <button type="button" className={LINK} aria-label={`Mudar as horas que faltou em ${name}`} onClick={() => setOpen("partial")}>
            Mudar
          </button>
        </p>
      )}

      {open === "partial" && (
        <HoursForm
          label={`Quantas horas você faltou em ${lesson.dayMonth}?`}
          hint={`De 1 a ${hours}. A aula tem ${hours} h.`}
          initial={absenceHours === null ? "" : String(absenceHours)}
          read={(text) => parseWholeHours(text, hours, tooManyHoursMessage(hours))}
          onCancel={() => close("partial")}
          onSave={async (missed) => {
            const problem = await problemOf(setLessonMarkAction(lesson.id, "partial", missed));
            if (problem === undefined) {
              close("partial");
              setSaved("Marca salva.");
            }
            return problem;
          }}
        />
      )}
      {open === "hours" && (
        <HoursForm
          label={`Horas da aula de ${lesson.dayMonth}`}
          hint={`No horário, a aula tem ${slotHours} h. Campo vazio usa essa duração.`}
          initial={String(hours)}
          read={(text) =>
            text.trim() === "" ? { ok: true, hours: null } : parseWholeHours(text, MAX_LESSON_HOURS, LESSON_TOO_LONG_MESSAGE)
          }
          onCancel={() => close("hours")}
          onSave={async (value) => {
            // Typing the length of the schedule is not a correction.
            const problem = await problemOf(setLessonHoursAction(lesson.id, value === slotHours ? null : value));
            if (problem === undefined) {
              close("hours");
              setSaved("Horas salvas.");
            }
            return problem;
          }}
        >
          {(save) =>
            lesson.corrected && (
              <button type="button" className={cn(LINK, "px-2")} onClick={() => save(null)}>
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

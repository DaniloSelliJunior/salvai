"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { Check } from "lucide-react";
import { setLessonMarkAction } from "@/actions/attendance";
import type { FormState } from "@/actions/form-state";
import { choiceStyle } from "@/components/forms/choice-style";
import { HoursForm } from "@/components/grades/hours-form";
import { type MarkedLesson, parseWholeHours, tooManyHoursMessage } from "@/domain/attendance";
import type { LessonRow } from "@/domain/attendance-view";

// The attendance mark of one lesson, shared by the list of the "Presença" tab
// and by "Aula de hoje": the four buttons, the hours of a partial absence and
// the saving. Each mark is saved on the click, and clicking the current one
// again clears it.

type Mark = NonNullable<MarkedLesson["mark"]>;

const MARKS: { mark: Mark; text: string; name: (lesson: string) => string }[] = [
  { mark: "attended", text: "Fui", name: (lesson) => `Marcar presença em ${lesson}` },
  { mark: "absent", text: "Faltei", name: (lesson) => `Marcar falta em ${lesson}` },
  { mark: "partial", text: "Faltei parte", name: (lesson) => `Marcar falta em parte da aula de ${lesson}` },
  { mark: "no_class", text: "Não teve aula", name: (lesson) => `Marcar que não teve aula em ${lesson}` },
];

export const LESSON_LINK =
  "inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50";

const FAILED = "Não foi possível salvar. Tente de novo.";
export const problemOf = (action: Promise<FormState>) =>
  action.then(
    ({ done, errors }) => (done ? undefined : (errors.hours ?? errors.form ?? FAILED)),
    () => FAILED,
  );

// `onChange`: a mark was clicked; the caller closes what else it has open.
export function useLessonMark(lesson: LessonRow, onChange?: () => void) {
  const [mark, showMark] = useOptimistic(lesson.mark);
  const [partialOpen, setPartialOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(""); // read aloud by a screen reader
  const partialButton = useRef<HTMLButtonElement>(null);

  function save(next: Mark | null) {
    setPartialOpen(false);
    setError(undefined);
    setSaved("");
    startTransition(async () => {
      showMark(next);
      const problem = await problemOf(setLessonMarkAction(lesson.id, next));
      setError(problem);
      setSaved(problem ? "" : next === null ? "Marca removida." : "Marca salva.");
    });
  }

  function click(clicked: Mark) {
    onChange?.();
    if (clicked === mark) return save(null);
    if (clicked !== "partial") return save(clicked);
    setError(undefined);
    setPartialOpen(!partialOpen);
  }

  return { mark, click, partialOpen, setPartialOpen, partialButton, error, saved, setSaved };
}

type LessonMark = ReturnType<typeof useLessonMark>;

export function MarkButtons({ lesson, state }: { lesson: LessonRow; state: LessonMark }) {
  const { mark, click, partialOpen, partialButton } = state;
  return (
    <div
      role="group"
      aria-label={`Presença em ${lesson.name}`}
      className="grid w-full shrink-0 grid-cols-2 gap-2 sm:w-auto sm:grid-cols-[repeat(4,8.5rem)]"
    >
      {MARKS.map((option) => {
        const pressed = option.mark === mark;
        return (
          <button
            key={option.mark}
            ref={option.mark === "partial" ? partialButton : undefined}
            type="button"
            aria-label={option.name(lesson.name)}
            aria-pressed={pressed}
            aria-expanded={option.mark === "partial" ? partialOpen : undefined}
            onClick={() => click(option.mark)}
            className={choiceStyle(pressed, "h-11")}
          >
            {pressed && <Check className="size-4 shrink-0" aria-hidden />}
            {option.text}
          </button>
        );
      })}
    </div>
  );
}

// Below the buttons: the hours missed in a partial absence, and their form.
export function PartialHours({ lesson, state }: { lesson: LessonRow; state: LessonMark }) {
  const { mark, partialOpen, setPartialOpen, partialButton, setSaved } = state;
  const { name, hours, absenceHours } = lesson;

  // The form that closes had the focus: give it back to what opened it.
  function close() {
    setPartialOpen(false);
    partialButton.current?.focus();
  }

  if (partialOpen)
    return (
      <HoursForm
        label={`Quantas horas você faltou em ${lesson.dayMonth}?`}
        hint={`De 1 a ${hours}. A aula tem ${hours} h.`}
        initial={absenceHours === null ? "" : String(absenceHours)}
        read={(text) => parseWholeHours(text, hours, tooManyHoursMessage(hours))}
        onCancel={close}
        onSave={async (missed) => {
          const problem = await problemOf(setLessonMarkAction(lesson.id, "partial", missed));
          if (problem === undefined) {
            close();
            setSaved("Marca salva.");
          }
          return problem;
        }}
      />
    );
  if (mark !== "partial" || absenceHours === null) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-3 text-sm lg:justify-end">
      <span>
        Faltou {absenceHours} h de {hours} h.
      </span>
      <button
        type="button"
        className={LESSON_LINK}
        aria-label={`Mudar as horas que faltou em ${name}`}
        onClick={() => setPartialOpen(true)}
      >
        Mudar
      </button>
    </p>
  );
}

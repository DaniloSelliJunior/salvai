"use client";

import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { FieldError } from "@/components/forms/field";
import { LESSON_LINK, MarkButtons, PartialHours, useLessonMark } from "@/components/grades/lesson-marks";
import { SectionTitle } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
import type { LessonRow, TodayView } from "@/domain/attendance-view";

// "Aula de hoje", first card of the overview (docs/especificacao.md, section 7.4): only
// the lessons of today are marked here; the others are in the "Presença" tab.
export function TodayLessons({ view, attendanceHref }: { view: TodayView; attendanceHref: string }) {
  const { lessons, next, unmarkedText } = view;
  return (
    <section aria-label="Aula de hoje" className="grid gap-3 rounded-[20px] border-2 border-b-[5px] border-border p-5">
      <SectionTitle icon={<CalendarClock />}>Aula de hoje</SectionTitle>
      {lessons.length > 0 ? (
        <ul aria-label="Aulas de hoje" className="grid gap-4">
          {lessons.map((lesson) => (
            <TodayLesson key={lesson.id} lesson={lesson} />
          ))}
        </ul>
      ) : (
        <div className="grid gap-1 text-[15px]">
          <p className="font-semibold">Sem aula hoje.</p>
          {next && (
            <p className="text-muted-foreground tabular-nums">
              Próxima aula: {next.dayMonth}, {next.weekday}, {next.time}.
            </p>
          )}
        </div>
      )}
      {unmarkedText && (
        <p className="flex flex-wrap items-center gap-x-3 border-t-2 border-border pt-2 text-[15px]">
          <span>{unmarkedText}</span>
          <Link href={attendanceHref} className={LESSON_LINK}>
            Marcar na aba Presença
          </Link>
        </p>
      )}
    </section>
  );
}

function TodayLesson({ lesson }: { lesson: LessonRow }) {
  const state = useLessonMark(lesson);
  return (
    <li className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 lg:flex-nowrap">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
            {lesson.dayMonth}, {lesson.weekday}
            {state.mark === null && <Badge variant="neutral">Falta marcar</Badge>}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {lesson.time} · {lesson.hours} h
          </p>
        </div>
        <MarkButtons lesson={lesson} state={state} />
      </div>
      <PartialHours lesson={lesson} state={state} />
      <FieldError id={`today-error-${lesson.id}`} message={state.error} />
      <span role="status" className="sr-only">
        {state.saved}
      </span>
    </li>
  );
}

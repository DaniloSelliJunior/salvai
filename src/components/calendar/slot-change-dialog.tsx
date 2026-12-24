"use client";

import { useState } from "react";
import { ArrowLeftRight, CalendarCheck, CalendarPlus, CircleAlert, Info } from "lucide-react";
import { WEEKDAYS } from "@/components/calendar/slot-dialog";
import { DateField } from "@/components/forms/date-field";
import { type Action, Field, SelectField } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";
import type { ScheduleSlotInput, TermPeriod } from "@/domain/generate-lessons";
import { previewSlotChange, type SlotChangePreview } from "@/domain/replace-slot";
import { parseSlotChange } from "@/domain/schemas";
import { describeSlot, slotName, weekdayName } from "@/domain/slot-conflict";
import { formatDayMonth, pluralize } from "@/lib/format";

const FIELDS = ["validFrom", "weekday", "location", "startTime", "endTime"] as const;
type Values = Record<(typeof FIELDS)[number], string>;

type Outcome =
  | { kind: "ready"; preview: SlotChangePreview }
  // Still filling in (neutral), or something to fix (terracotta).
  | { kind: "incomplete" | "problem"; message: string };

// "Trocar a partir de…": the class changes its day, hours or place from a
// date on. The box below the fields shows the result before sending, with the
// same rule (domain/replace-slot.ts) the server runs again.
export function SlotChangeDialog({
  action,
  term,
  slot,
  others,
  holidays,
}: {
  action: Action;
  term: TermPeriod;
  slot: ScheduleSlotInput;
  others: ScheduleSlotInput[];
  holidays: string[];
}) {
  const initial: Values = {
    validFrom: "",
    weekday: String(slot.weekday),
    location: slot.location ?? "",
    startTime: slot.startTime,
    endTime: slot.endTime,
  };
  const [values, setValues] = useState(initial);
  const set = (name: keyof Values) => (value: string) => setValues((current) => ({ ...current, [name]: value }));

  const outcome = readOutcome();

  function readOutcome(): Outcome {
    const parsed = parseSlotChange(term, values);
    if (!parsed.ok) {
      const first = FIELDS.find((name) => parsed.errors[name]);
      return { kind: "incomplete", message: (first && parsed.errors[first]) ?? "Preencha os campos acima." };
    }
    const preview = previewSlotChange(slot, parsed.change, others, term, holidays);
    if (preview.ok) return { kind: "ready", preview };
    return { kind: preview.reason === "unchanged" ? "incomplete" : "problem", message: preview.message };
  }

  return (
    <FormDialog
      action={action}
      mode="edit"
      trigger={`Trocar a partir de… (${slotName(slot)})`}
      triggerIcon={<ArrowLeftRight aria-hidden />}
      initial={initial}
      onOpen={() => setValues(initial)}
      title="Trocar o horário a partir de uma data"
      description={`Horário atual: ${describeSlot(slot)}. As aulas até a véspera da troca ficam como estão.`}
      submit={{
        label: "Trocar horário",
        pending: "Trocando…",
        blocked: outcome.kind === "ready" ? undefined : "Para trocar, resolva o que a caixa acima diz.",
      }}
    >
      {({ values: sent, errors }) => (
        <>
          <DateField
            name="validFrom"
            label="Vale o novo horário a partir de"
            required
            min={term.startDate}
            max={term.endDate}
            defaultValue={sent.validFrom}
            error={errors.validFrom}
            onValueChange={set("validFrom")}
          />
          <div className="grid grid-cols-2 items-start gap-x-4 gap-y-5">
            <SelectField
              name="weekday"
              label="Dia da semana"
              items={WEEKDAYS}
              defaultValue={sent.weekday}
              error={errors.weekday}
              onValueChange={set("weekday")}
            />
            <Field
              name="location"
              label="Local (opcional)"
              placeholder="Sala 12"
              maxLength={80}
              defaultValue={sent.location}
              error={errors.location}
              onChange={(event) => set("location")(event.currentTarget.value)}
            />
            <Field
              name="startTime"
              label="Início"
              type="time"
              required
              defaultValue={sent.startTime}
              error={errors.startTime}
              onChange={(event) => set("startTime")(event.currentTarget.value)}
            />
            <Field
              name="endTime"
              label="Fim"
              type="time"
              required
              defaultValue={sent.endTime}
              error={errors.endTime}
              onChange={(event) => set("endTime")(event.currentTarget.value)}
            />
          </div>
          <PreviewBox slot={slot} outcome={outcome} />
        </>
      )}
    </FormDialog>
  );
}

const when = (slot: { weekday: number; startTime: string; endTime: string }) =>
  `${weekdayName(slot.weekday)}, ${slot.startTime}–${slot.endTime}`;

function PreviewBox({ slot, outcome }: { slot: ScheduleSlotInput; outcome: Outcome }) {
  return (
    <section
      aria-label="O que vai acontecer"
      aria-live="polite"
      className="grid gap-2 rounded-[14px] border-2 border-border bg-muted px-4 py-3 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0"
    >
      <h3 className="font-semibold">O que vai acontecer</h3>
      {outcome.kind === "ready" ? (
        <ReadyLines slot={slot} preview={outcome.preview} />
      ) : (
        <p className={outcome.kind === "problem" ? "flex gap-2 text-destructive" : "flex gap-2 text-muted-foreground"}>
          {outcome.kind === "problem" ? <CircleAlert aria-hidden /> : <Info aria-hidden />}
          {outcome.message}
        </p>
      )}
    </section>
  );
}

function ReadyLines({ slot, preview }: { slot: ScheduleSlotInput; preview: SlotChangePreview }) {
  const { oldValidUntil, next, keptLessons, newLessons } = preview;
  // A class with an end of validity keeps it: "em diante" would be wrong.
  const span = next.validUntil
    ? `De ${formatDayMonth(next.validFrom)} até ${formatDayMonth(next.validUntil)}`
    : `De ${formatDayMonth(next.validFrom)} em diante`;
  return (
    <>
      <p className="flex gap-2 tabular-nums">
        <CalendarCheck aria-hidden />
        <span>
          <strong>Até {formatDayMonth(oldValidUntil)}:</strong> {when(slot)} · {pluralize(keptLessons, "aula", "aulas")},{" "}
          {keptLessons === 1 ? "não muda" : "não mudam"}.
        </span>
      </p>
      <p className="flex gap-2 tabular-nums">
        <CalendarPlus aria-hidden />
        <span>
          <strong>{span}:</strong> {when(next)} · {pluralize(newLessons, "aula nova", "aulas novas")} (as antigas depois
          dessa data saem).
        </span>
      </p>
    </>
  );
}

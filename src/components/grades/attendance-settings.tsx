"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { saveAttendanceSettingsAction } from "@/actions/grades";
import { Field, FieldError, useFormAction } from "@/components/forms/field";
import { Button } from "@/components/ui/button";

export type AttendanceSettingsValues = { workloadHours: number | null; minimumAttendance: number | null };

// 0.75 -> "75", as the field shows it; the server turns it back into 0.75.
const percentInput = (fraction: number | null) =>
  fraction === null ? "" : (fraction * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2, useGrouping: false });

// Workload and minimum attendance of the course. While one of them is missing
// the form is open, since nothing else can be shown; after that, "Editar".
export function AttendanceSettings({ courseId, ...values }: AttendanceSettingsValues & { courseId: string }) {
  const incomplete = values.workloadHours === null || values.minimumAttendance === null;
  const [open, setOpen] = useState(false);
  // The form that closed had the focus: the button that takes its place gets it.
  const [used, setUsed] = useState(false);
  const close = () => {
    setOpen(false);
    setUsed(true);
  };

  if (!incomplete && !open)
    return (
      <button
        type="button"
        autoFocus={used}
        aria-label="Editar carga horária e presença mínima"
        className="inline-flex min-h-11 items-center gap-1.5 justify-self-start rounded-md text-sm font-semibold text-link outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        onClick={() => setOpen(true)}
      >
        <Pencil className="size-4" aria-hidden />
        Editar
      </button>
    );
  return <SettingsForm courseId={courseId} values={values} onDone={close} onCancel={incomplete ? undefined : close} />;
}

function SettingsForm({
  courseId,
  values,
  onDone,
  onCancel,
}: {
  courseId: string;
  values: AttendanceSettingsValues;
  onDone: () => void;
  onCancel?: () => void; // only when the form was opened by the student
}) {
  const [state, action, pending] = useFormAction(saveAttendanceSettingsAction.bind(null, courseId), onDone);
  const typed = { workloadHours: values.workloadHours?.toString() ?? "", minimumAttendance: percentInput(values.minimumAttendance), ...state.values };
  return (
    <form
      action={action}
      className="grid gap-4 rounded-[14px] bg-muted p-4"
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel?.();
      }}
    >
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          name="workloadHours"
          label="Carga horária (horas)"
          hint="Está no plano de ensino. Ex.: 60"
          inputMode="numeric"
          autoComplete="off"
          autoFocus={onCancel !== undefined}
          defaultValue={typed.workloadHours}
          error={state.errors.workloadHours}
        />
        <Field
          name="minimumAttendance"
          label="Presença mínima (%)"
          hint="Está no plano de ensino. Ex.: 75"
          inputMode="decimal"
          autoComplete="off"
          defaultValue={typed.minimumAttendance}
          error={state.errors.minimumAttendance}
        />
      </div>
      <FieldError id="attendance-settings-error" message={state.errors.form} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  );
}

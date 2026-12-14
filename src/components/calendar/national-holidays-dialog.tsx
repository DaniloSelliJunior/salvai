"use client";

import { Landmark } from "lucide-react";
import type { Action } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";
import { formatIsoDateWithWeekday } from "@/lib/format";

export type NationalHolidayOption = {
  date: string;
  title: string;
  optional: boolean; // ponto facultativo
  exists: boolean; // the term already has a holiday on this date
};

// The national holidays of the term, for the student to confirm before
// anything is saved. Legal holidays come checked; "ponto facultativo"
// (Carnaval, Corpus Christi) unchecked; dates that already have a holiday
// are shown but cannot be checked.
export function NationalHolidaysDialog({
  action,
  holidays,
  label = "Adicionar feriados nacionais",
}: {
  action: Action;
  holidays: NationalHolidayOption[];
  label?: string;
}) {
  const available = holidays.filter((holiday) => !holiday.exists).length;
  return (
    <FormDialog
      action={action}
      trigger={label}
      triggerIcon={<Landmark />}
      title="Feriados nacionais no semestre"
      description={
        available > 0
          ? "Confira a lista e desmarque o que não vale para a sua faculdade. As aulas desses dias saem de todas as disciplinas."
          : "Todos os feriados nacionais do semestre já estão cadastrados."
      }
      submit={{ label: "Adicionar marcados", pending: "Adicionando…", disabled: available === 0 }}
    >
      {() => (
        <fieldset className="grid gap-2">
          <legend className="sr-only">Feriados para adicionar</legend>
          <ul className="grid max-h-[50vh] gap-2 overflow-y-auto pr-1">
            {holidays.map((holiday) => (
              <li key={holiday.date}>
                <label
                  className={
                    holiday.exists
                      ? "flex items-center gap-3 rounded-[14px] border-2 border-border bg-muted px-3 py-2.5 text-muted-foreground"
                      : "flex cursor-pointer items-center gap-3 rounded-[14px] border-2 border-border px-3 py-2.5 hover:bg-muted"
                  }
                >
                  <input
                    type="checkbox"
                    name="date"
                    value={holiday.date}
                    defaultChecked={!holiday.optional && !holiday.exists}
                    disabled={holiday.exists}
                    className="size-5 shrink-0 accent-foreground"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{holiday.title}</span>
                    <span className="block text-sm text-muted-foreground">
                      {formatIsoDateWithWeekday(holiday.date)}
                      {holiday.optional && " · ponto facultativo"}
                      {holiday.exists && " · já cadastrado"}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
    </FormDialog>
  );
}

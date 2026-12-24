"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import type { FormState } from "@/actions/form-state";
import { DateField } from "@/components/forms/date-field";
import { NOTICE } from "@/components/grades/rule-source";
import { termDatesNotice } from "@/domain/term-dates";

// The two dates of a term, when creating and when editing, with a notice
// that follows the typing and never blocks.
export function TermDates({
  values,
  errors,
  today,
}: {
  values: Record<string, string>;
  errors: FormState["errors"];
  today: string;
}) {
  const [start, setStart] = useState(values.startDate ?? "");
  const [end, setEnd] = useState(values.endDate ?? "");
  const notice = termDatesNotice(start, end, today);
  return (
    <div className="grid gap-5">
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <DateField
          name="startDate"
          label="Início"
          required
          defaultValue={values.startDate}
          error={errors.startDate}
          onValueChange={setStart}
        />
        <DateField name="endDate" label="Fim" required defaultValue={values.endDate} error={errors.endDate} onValueChange={setEnd} />
      </div>
      <div aria-live="polite" className="empty:hidden">
        {notice.length > 0 && (
          <p className={NOTICE}>
            <TriangleAlert aria-hidden />
            <span className="min-w-0">{notice.join(" ")}</span>
          </p>
        )}
      </div>
    </div>
  );
}

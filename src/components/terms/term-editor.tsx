"use client";

import { deleteTermAction, updateTermAction } from "@/actions/terms";
import { EditDialog } from "@/components/forms/edit-dialog";
import { Field } from "@/components/forms/field";
import { TermDates } from "@/components/terms/term-dates";
import type { TermContents } from "@/db/term-edits";
import { termRemovalLines } from "@/domain/removal-text";

// "Editar semestre", in the header of the term. "Apagar semestre" only
// exists while the term has no courses and no files.
export function TermEditor({
  term,
  contents,
  today,
}: {
  term: { id: string; name: string; startDate: string; endDate: string };
  contents: TermContents;
  today: string;
}) {
  return (
    <EditDialog
      label="Editar semestre"
      description="Mudar as datas recalcula as aulas do semestre."
      action={updateTermAction.bind(null, term.id)}
      initial={{ name: term.name, startDate: term.startDate, endDate: term.endDate }}
      submit={{ label: "Salvar", pending: "Salvando…" }}
      remove={
        contents.empty
          ? {
              label: "Apagar semestre",
              title: `Apagar "${term.name}"?`,
              lines: termRemovalLines(contents),
              action: deleteTermAction.bind(null, term.id),
            }
          : undefined
      }
    >
      {({ values, errors }) => (
        <>
          <Field name="name" label="Nome" required maxLength={40} defaultValue={values.name} error={errors.name} />
          <TermDates values={values} errors={errors} today={today} />
        </>
      )}
    </EditDialog>
  );
}

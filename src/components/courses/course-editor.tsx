"use client";

import { deleteCourseAction, updateCourseAction } from "@/actions/courses";
import { EditDialog } from "@/components/forms/edit-dialog";
import { Field } from "@/components/forms/field";
import { type CourseContents, courseRemovalLines } from "@/domain/removal-text";

// "Editar disciplina", in the header of every tab of the course.
export function CourseEditor({
  course,
  contents,
}: {
  course: { id: string; name: string; professor: string | null };
  contents: CourseContents;
}) {
  return (
    <EditDialog
      label="Editar disciplina"
      description="Os arquivos, as notas e o horário continuam como estão."
      action={updateCourseAction.bind(null, course.id)}
      initial={{ name: course.name, professor: course.professor ?? "" }}
      submit={{ label: "Salvar", pending: "Salvando…" }}
      remove={{
        label: "Apagar disciplina",
        title: `Apagar "${course.name}"?`,
        lines: courseRemovalLines(contents),
        action: deleteCourseAction.bind(null, course.id),
      }}
    >
      {({ values, errors }) => (
        <>
          <Field name="name" label="Nome" required maxLength={80} defaultValue={values.name} error={errors.name} />
          <Field
            name="professor"
            label="Professor (opcional)"
            maxLength={80}
            defaultValue={values.professor}
            error={errors.professor}
          />
        </>
      )}
    </EditDialog>
  );
}

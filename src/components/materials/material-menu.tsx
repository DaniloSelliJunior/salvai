"use client";

import { useRef, useState } from "react";
import { Ellipsis, FolderInput, Pencil, Trash2 } from "lucide-react";
import { deleteMaterialAction, moveMaterialAction, renameMaterialAction } from "@/actions/materials";
import { DeleteDialog } from "@/components/forms/delete-dialog";
import { Field, SelectField } from "@/components/forms/field";
import { FormDialog } from "@/components/forms/form-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { MaterialUse } from "@/db/material-edits";
import type { ReadingStatus } from "@/domain/ai-reading";
import { TERM_WIDE, TERM_WIDE_LABEL } from "@/domain/material-place";
import { ORIGINAL_NAME_MAX } from "@/domain/original-name";
import { fileRemovalLines } from "@/domain/removal-text";

type Opened = "rename" | "move" | "delete" | null;

// The "⋯" of a file: rename, move, delete. The menu closes before a dialog
// opens, and each dialog gives the focus back to the "⋯".
export function MaterialMenu({
  material,
  courses,
}: {
  material: { id: string; originalName: string; courseId: string | null; use: MaterialUse; reading: { status: ReadingStatus } | null };
  courses: { id: string; name: string }[]; // of the term
}) {
  const [opened, setOpened] = useState<Opened>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const control = (which: Opened) => ({
    open: opened === which,
    onOpenChange: (open: boolean) => setOpened(open ? which : null),
  });

  const places = [
    ...courses.filter((course) => course.id !== material.courseId).map((course) => ({ value: course.id, label: course.name })),
    ...(material.courseId ? [{ value: TERM_WIDE, label: TERM_WIDE_LABEL }] : []),
  ];

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          render={<Button variant="ghost" className="mr-3 size-11 shrink-0 p-0 text-muted-foreground" title="Mais opções" />}
        >
          <Ellipsis aria-hidden />
          <span className="sr-only">Mais opções de {material.originalName}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuItem onClick={() => setOpened("rename")}>
            <Pencil aria-hidden />
            Renomear
          </DropdownMenuItem>
          {places.length > 0 && (
            <DropdownMenuItem onClick={() => setOpened("move")}>
              <FolderInput aria-hidden />
              Mover para outra disciplina
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setOpened("delete")}>
            <Trash2 aria-hidden />
            Apagar arquivo
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <FormDialog
        action={renameMaterialAction.bind(null, material.id)}
        control={control("rename")}
        finalFocus={trigger}
        initial={{ name: material.originalName }}
        title="Renomear arquivo"
        description="Só o nome muda; o arquivo continua o mesmo."
        submit={{ label: "Salvar", pending: "Salvando…" }}
      >
        {({ values, errors }) => (
          <Field
            name="name"
            label="Novo nome"
            required
            maxLength={ORIGINAL_NAME_MAX}
            defaultValue={values.name}
            error={errors.name}
          />
        )}
      </FormDialog>

      <FormDialog
        action={moveMaterialAction.bind(null, material.id)}
        control={control("move")}
        finalFocus={trigger}
        initial={{ place: places[0]?.value ?? "" }}
        title="Mover para outra disciplina"
        description="Só o arquivo muda de lugar; o que já foi cadastrado a partir dele continua onde está."
        submit={{ label: "Mover arquivo", pending: "Movendo…" }}
      >
        {({ values, errors }) => (
          <SelectField name="place" label="Mover para" items={places} defaultValue={values.place} error={errors.place} />
        )}
      </FormDialog>

      <DeleteDialog
        {...control("delete")}
        finalFocus={trigger}
        title={`Apagar "${material.originalName}"?`}
        lines={fileRemovalLines(material.use, material.reading?.status ?? null)}
        confirm="Apagar arquivo"
        action={deleteMaterialAction.bind(null, material.id)}
      />
    </>
  );
}

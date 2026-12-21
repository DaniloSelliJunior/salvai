"use client";

import { useState } from "react";
import { Link2, X } from "lucide-react";
import { DeleteButton } from "@/components/forms/delete-button";
import { FieldError } from "@/components/forms/field";
import { ChoiceGroup, EditorField, GROUP_LABEL, SwitchRow } from "@/components/grades/rule-editor/fields";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  type EditorAssessment,
  type EditorComponent,
  type EditorErrors,
  componentField,
  itemField,
} from "@/domain/grading/rule-editor";
import { formatDayMonth } from "@/lib/format";
import { cn } from "@/lib/utils";

const AGGREGATION = [
  { value: "average", text: "Média simples" },
  { value: "weighted", text: "Média ponderada" },
] as const;

// One component of the average: what it weighs, its minimum and the
// assessments that grade it.
export function ComponentRow({
  component,
  assessments,
  free,
  errors,
  onChange,
  onLink,
  onUnlink,
  onRemove,
}: {
  component: EditorComponent;
  assessments: ReadonlyMap<string, EditorAssessment>;
  free: readonly EditorAssessment[]; // may still be linked
  errors: EditorErrors;
  onChange: (values: Partial<EditorComponent>) => void;
  onLink: (assessment: EditorAssessment) => void;
  onUnlink: (itemId: string) => void;
  onRemove: () => void;
}) {
  const { id, items } = component;
  const error = (field: Parameters<typeof componentField>[1]) => errors[componentField(id, field)];
  const title = component.name.trim() || "sem nome";
  const linksError = error("links");

  return (
    <li aria-label={`Componente ${title}`} className="grid gap-4 py-5 first:pt-0 last:pb-0">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
          <EditorField
            className="max-sm:col-span-2"
            label="Nome"
            maxLength={80}
            value={component.name}
            onChange={(name) => onChange({ name })}
            error={error("name")}
          />
          <EditorField
            label="Peso (%)"
            inputMode="decimal"
            value={component.weight}
            onChange={(weight) => onChange({ weight })}
            error={error("weight")}
          />
          <MinimumField value={component.minimum} onChange={(minimum) => onChange({ minimum })} error={error("minimum")} />
        </div>
        <div className="pt-[22px]">
          <DeleteButton
            what={`componente "${title}"`}
            description="O componente sai da regra, com o peso, a nota mínima e as ligações. As avaliações e as notas continuam cadastradas."
            action={async () => {
              onRemove();
              return { errors: {}, done: true };
            }}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <p className={GROUP_LABEL}>Avaliações ligadas</p>
        <div className="flex flex-wrap items-center gap-2">
          {items.map((item) => {
            const date = item.assessmentId && assessments.get(item.assessmentId)?.date;
            return (
              <span key={item.id} className={cn(badgeVariants({ variant: "neutral" }), "h-auto min-h-11 max-w-full shrink py-0 pr-0 pl-4 text-sm whitespace-normal")}>
                <span className="min-w-0 break-words">
                  {item.name}
                  {date && ` · ${formatDayMonth(date)}`}
                  {!item.assessmentId && " · sem avaliação cadastrada"}
                </span>
                <button
                  type="button"
                  aria-label={`Desligar ${item.name}`}
                  title={`Desligar ${item.name}`}
                  onClick={() => onUnlink(item.id)}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:bg-border-strong/20 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </span>
            );
          })}
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" />}>
              <Link2 aria-hidden />
              Ligar avaliação
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-auto max-w-[calc(100vw-2rem)] min-w-(--anchor-width)">
              {free.length === 0 && <DropdownMenuItem disabled>Nenhuma avaliação livre</DropdownMenuItem>}
              {free.map((assessment) => (
                <DropdownMenuItem key={assessment.id} onClick={() => onLink(assessment)}>
                  <span className="min-w-0 break-words">
                    {assessment.name}
                    {assessment.date && ` · ${formatDayMonth(assessment.date)}`}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <FieldError id={`${id}-links-error`} message={linksError} />
      </div>

      {items.length > 1 && (
        <div className="grid gap-4 rounded-[14px] bg-muted p-4">
          <ChoiceGroup
            label="Várias avaliações neste componente: como entram?"
            options={AGGREGATION}
            chosen={[component.aggregation]}
            onChoose={(aggregation) => onChange({ aggregation })}
          />
          {component.aggregation === "weighted" && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <EditorField
                  key={item.id}
                  label={`Peso de ${item.name} (%)`}
                  inputMode="decimal"
                  value={item.weight}
                  onChange={(weight) => onChange({ items: items.map((other) => (other.id === item.id ? { ...other, weight } : other)) })}
                  error={errors[itemField(item.id)]}
                />
              ))}
            </div>
          )}
          <SwitchRow label="Descartar a menor nota" checked={component.drops} onChange={(drops) => onChange({ drops })} />
          {component.drops && (
            <EditorField
              className="sm:max-w-40"
              label="Quantas"
              inputMode="numeric"
              value={component.dropCount}
              onChange={(dropCount) => onChange({ dropCount })}
              error={error("drop")}
            />
          )}
        </div>
      )}
    </li>
  );
}

// Most components have no minimum: a button says so and opens the field.
function MinimumField({ value, onChange, error }: { value: string; onChange: (value: string) => void; error?: string }) {
  const [open, setOpen] = useState(false);
  if (open || value !== "")
    return (
      <EditorField
        label="Nota mínima"
        inputMode="decimal"
        autoFocus={open}
        value={value}
        onChange={(next) => {
          setOpen(true); // stays while the student clears it to type again
          onChange(next);
        }}
        onBlur={() => setOpen(false)}
        error={error}
      />
    );
  return (
    <div className="grid content-start gap-2">
      <p className={cn(GROUP_LABEL, "leading-none")}>Nota mínima</p>
      <Button variant="outline" className="px-3 text-sm" aria-label="Nota mínima: sem mínimo. Definir" onClick={() => setOpen(true)}>
        sem mínimo
      </Button>
    </div>
  );
}

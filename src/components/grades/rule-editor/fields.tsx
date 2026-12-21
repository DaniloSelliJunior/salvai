"use client";

import { useId } from "react";
import { Check } from "lucide-react";
import { choiceStyle } from "@/components/forms/choice-style";
import { FieldError } from "@/components/forms/field";
import { SectionTitle } from "@/components/layout/page-header";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

// Pieces of the rule editor. Controlled, unlike src/components/forms/field:
// the weights sum and the lists change as the student types.

// The look of <Label>, for a title that belongs to a group and not to one field.
export const GROUP_LABEL = "font-display text-sm font-bold";

const CARD = "grid gap-5 rounded-[20px] border-2 border-b-[5px] border-border p-5";

// A card with its title; `side` stays on the right, also on a phone.
export function EditorCard({
  title,
  icon,
  description,
  side,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  description?: string;
  side?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section aria-label={title} className={CARD}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionTitle icon={icon} description={description}>
            {title}
          </SectionTitle>
        </div>
        {side}
      </div>
      {children}
    </section>
  );
}

export function EditorField({
  label,
  value,
  onChange,
  error,
  className,
  ...input
}: Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = useId();
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        {...input}
      />
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

// 48 x 28 px; the invisible frame around it makes a 44 px target. The knob
// changes side, so the color does not say it alone.
export function Switch({
  label,
  checked,
  onChange,
  disabled,
  describedBy,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 px-0.5 outline-none after:absolute after:-inset-2.5 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50",
        checked ? "border-link bg-link-soft" : "border-border-strong bg-background",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-5 rounded-full transition-transform motion-reduce:transition-none",
          checked ? "translate-x-5 bg-link" : "bg-control-edge",
        )}
      />
    </button>
  );
}

// A switch with its label in the text beside it.
export function SwitchRow({ label, hint, ...props }: React.ComponentProps<typeof Switch> & { hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="font-semibold">{label}</p>
        {hint && (
          <p id={id} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )}
      </div>
      <Switch label={label} describedBy={hint ? id : undefined} {...props} />
    </div>
  );
}

// Buttons where one (or, with chips, several) may be chosen: blue and with
// the check when chosen.
export function ChoiceGroup<T extends string>({
  label,
  options,
  chosen,
  onChoose,
  error,
  className,
}: {
  label: string;
  options: readonly { value: T; text: string }[];
  chosen: readonly T[];
  onChoose: (value: T) => void;
  error?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <p className={GROUP_LABEL}>{label}</p>
      <div role="group" aria-label={label} aria-describedby={error ? id : undefined} className={cn("flex flex-wrap gap-2", className)}>
        {options.map(({ value, text }) => {
          const isChosen = chosen.includes(value);
          return (
            <button
              key={value}
              type="button"
              aria-pressed={isChosen}
              onClick={() => onChoose(value)}
              className={choiceStyle(isChosen, "max-w-full px-4 py-1.5")}
            >
              {isChosen && <Check className="size-4 shrink-0" aria-hidden />}
              <span className="min-w-0 break-words">{text}</span>
            </button>
          );
        })}
      </div>
      <FieldError id={id} message={error} />
    </div>
  );
}

const NONE = "none";

// Which registered exam is the substitute or the recovery.
export function ExamSelect({
  label,
  value,
  exams,
  onChange,
  error,
}: {
  label: string;
  value: string | null;
  exams: readonly { id: string; name: string }[];
  onChange: (value: string | null) => void;
  error?: string;
}) {
  const id = useId();
  const items = [{ value: NONE, label: "Ainda não cadastrada" }, ...exams.map((exam) => ({ value: exam.id, label: exam.name }))];
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={items} value={value ?? NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
        <SelectTrigger
          id={id}
          className="w-full sm:max-w-md"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

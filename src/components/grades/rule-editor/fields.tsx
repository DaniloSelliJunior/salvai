"use client";

import { useId } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { choiceStyle } from "@/components/forms/choice-style";
import { FieldError } from "@/components/forms/field";
import { SectionTitle } from "@/components/layout/page-header";
import { Badge } from "@/components/ui/badge";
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

// ---- "Confira": a field the proposal of the AI is not sure about ----

const FLAGGED = "border-highlight-edge bg-highlight-soft";

// Several controls under one flag; without it, just a wrapper.
export const flagBox = (flag: string | undefined, className?: string) =>
  cn(className, flag && cn("rounded-[14px] border p-3", FLAGGED));

// The title of a field with the word "Confira" beside it. The badge is
// taller than the title; side by side on a wide screen, it does not push the
// field below its neighbours.
export function FlagTitle({ flag, children }: { flag?: string; children: React.ReactNode }) {
  return (
    <div tabIndex={flag ? -1 : undefined} data-flagged={flag ? "" : undefined} className="flex flex-wrap items-center gap-x-2 gap-y-1.5 outline-none">
      {children}
      {flag && (
        <Badge variant="uncertain" className="border-highlight-edge sm:-my-1.5">
          <TriangleAlert aria-hidden />
          Confira
        </Badge>
      )}
    </div>
  );
}

// The titles with "Confira" on the screen now. A flag of a part that is
// closed (a recovery turned off) is not there, so it does not count.
export const flaggedTitles = (form: HTMLElement | null) => [...(form?.querySelectorAll<HTMLElement>("[data-flagged]") ?? [])];

// Where the student changes a flagged field: the closest control around its
// title, or the title itself when that control is disabled.
export function flaggedControl(title: HTMLElement): HTMLElement {
  for (let box = title.parentElement; box; box = box.parentElement) {
    const control = box.querySelector<HTMLButtonElement | HTMLInputElement>("input, [aria-haspopup]") ?? box.querySelector("button");
    if (control) return control.disabled ? title : control;
  }
  return title;
}

export function FlagText({ id, flag }: { id?: string; flag?: string }) {
  return (
    flag && (
      <p id={id} className="text-sm break-words">
        {flag}
      </p>
    )
  );
}

const describedBy = (id: string, error?: string, flag?: string) =>
  [error && `${id}-error`, flag && `${id}-flag`].filter(Boolean).join(" ") || undefined;

export function EditorField({
  label,
  value,
  onChange,
  error,
  flag,
  className,
  ...input
}: Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  flag?: string;
}) {
  const id = useId();
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <FlagTitle flag={flag}>
        <Label htmlFor={id}>{label}</Label>
      </FlagTitle>
      <Input
        id={id}
        autoComplete="off"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, error, flag)}
        className={cn(flag && FLAGGED)}
        {...input}
      />
      <FlagText id={`${id}-flag`} flag={flag} />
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
export function SwitchRow({ label, hint, flag, ...props }: React.ComponentProps<typeof Switch> & { hint?: string; flag?: string }) {
  const id = useId();
  return (
    <div className={flagBox(flag, "flex items-start justify-between gap-4")}>
      <div className={cn("min-w-0", flag && "grid gap-1.5")}>
        <FlagTitle flag={flag}>
          <p className="font-semibold">{label}</p>
        </FlagTitle>
        <div id={id}>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          <FlagText flag={flag} />
        </div>
      </div>
      <Switch label={label} describedBy={hint || flag ? id : undefined} {...props} />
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
  flag,
  className,
}: {
  label: string;
  options: readonly { value: T; text: string }[];
  chosen: readonly T[];
  onChoose: (value: T) => void;
  error?: string;
  flag?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={flagBox(flag, "grid gap-2")}>
      <FlagTitle flag={flag}>
        <p className={GROUP_LABEL}>{label}</p>
      </FlagTitle>
      <FlagText id={`${id}-flag`} flag={flag} />
      <div role="group" aria-label={label} aria-describedby={describedBy(id, error, flag)} className={cn("flex flex-wrap gap-2", className)}>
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
      <FieldError id={`${id}-error`} message={error} />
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
  flag,
}: {
  label: string;
  value: string | null;
  exams: readonly { id: string; name: string }[];
  onChange: (value: string | null) => void;
  error?: string;
  flag?: string;
}) {
  const id = useId();
  const items = [{ value: NONE, label: "Ainda não cadastrada" }, ...exams.map((exam) => ({ value: exam.id, label: exam.name }))];
  return (
    <div className={flagBox(flag, "grid gap-2")}>
      <FlagTitle flag={flag}>
        <Label htmlFor={id}>{label}</Label>
      </FlagTitle>
      <FlagText id={`${id}-flag`} flag={flag} />
      <Select items={items} value={value ?? NONE} onValueChange={(next) => onChange(next === NONE ? null : next)}>
        <SelectTrigger
          id={id}
          className="w-full sm:max-w-md"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error, flag)}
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

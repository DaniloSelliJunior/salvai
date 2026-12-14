"use client";

import { CalendarClock, ClipboardList, Info, Save } from "lucide-react";
import { AI_MAX_FILE_BYTES, type ReadingFlow, TOO_LARGE_FOR_AI_MESSAGE } from "@/domain/ai-reading";
import { cn } from "@/lib/utils";

export type ReadingChoiceValue = ReadingFlow | "none";

const options: { value: ReadingChoiceValue; label: string; Icon: typeof Save }[] = [
  { value: "none", label: "Só guardar", Icon: Save },
  { value: "schedule", label: "Ler horário", Icon: CalendarClock },
  { value: "syllabus", label: "Ler plano", Icon: ClipboardList },
];

// "Só guardar", "Ler horário" or "Ler plano" in the upload dialog (AGENTS.md,
// stage 2, step 9). Native radio buttons, so the arrow keys move between
// them. A file above 14 MB cannot be read: the reading options are disabled
// and the dialog says why. The line about Google is always visible.
export function ReadingChoice({
  value,
  onChange,
  fileSize,
}: {
  value: ReadingChoiceValue;
  onChange: (value: ReadingChoiceValue) => void;
  fileSize: number | undefined;
}) {
  const tooLarge = fileSize !== undefined && fileSize > AI_MAX_FILE_BYTES;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Leitura com IA</legend>
      <div className="grid grid-cols-3 gap-1 rounded-[14px] border-2 border-border bg-muted p-1">
        {options.map(({ value: option, label, Icon }) => {
          const disabled = tooLarge && option !== "none";
          return (
            <label
              key={option}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border-2 px-2 text-center text-sm font-semibold has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                value === option
                  ? "border-graphite border-b-4 bg-surface text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
                disabled && "cursor-not-allowed opacity-50 hover:text-muted-foreground",
              )}
            >
              <input
                type="radio"
                name="aiFlow"
                value={option}
                checked={value === option}
                disabled={disabled}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <Icon className="size-[18px] shrink-0 max-sm:hidden" aria-hidden />
              {label}
            </label>
          );
        })}
      </div>
      {tooLarge ? (
        <p className="text-sm text-muted-foreground">{TOO_LARGE_FOR_AI_MESSAGE}</p>
      ) : (
        <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          Na leitura, o arquivo vai para o Google.
        </p>
      )}
    </fieldset>
  );
}

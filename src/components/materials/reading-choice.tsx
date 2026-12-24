"use client";

import { CalendarClock, Check, ClipboardList, Info, PowerOff, Save } from "lucide-react";
import { choiceStyle } from "@/components/forms/choice-style";
import { AI_MAX_FILE_BYTES, type ReadingFlow, TOO_LARGE_FOR_AI_MESSAGE } from "@/domain/ai-reading";

export type ReadingChoiceValue = ReadingFlow | "none";

const options: { value: ReadingChoiceValue; label: string; Icon: typeof Save }[] = [
  { value: "none", label: "Só guardar", Icon: Save },
  { value: "schedule", label: "Ler horário", Icon: CalendarClock },
  { value: "syllabus", label: "Ler plano", Icon: ClipboardList },
];

// "Só guardar", "Ler horário" or "Ler plano" in the upload dialog (docs/especificacao.md,
// section 7.3.1). Native radio buttons, so the arrow keys move between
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
      <div className="grid grid-cols-3 gap-2">
        {options.map(({ value: option, label, Icon }) => {
          const disabled = tooLarge && option !== "none";
          return (
            <label
              key={option}
              className={choiceStyle(
                value === option,
                disabled ? "cursor-not-allowed opacity-50 hover:bg-background" : "cursor-pointer",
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
              {value === option ? (
                <Check className="size-4 shrink-0" aria-hidden />
              ) : (
                <Icon className="size-[18px] shrink-0 max-sm:hidden" aria-hidden />
              )}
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

// In the place of the choice, when no AI provider is configured.
export function ReadingOff() {
  return (
    <div className="flex items-start gap-3 rounded-[16px] border-2 border-border bg-muted px-4 py-3">
      <PowerOff className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
      <div className="grid gap-0.5">
        <p className="font-semibold">A leitura por IA está desligada</p>
        <p className="text-sm text-muted-foreground">
          Falta configurar a chave. O README explica como. O arquivo será guardado mesmo assim.
        </p>
      </div>
    </div>
  );
}

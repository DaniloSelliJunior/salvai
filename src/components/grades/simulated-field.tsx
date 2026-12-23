import { FieldError } from "@/components/forms/field";
import { Input } from "@/components/ui/input";
import { gradeInputText } from "@/domain/grading/grade-text";

// The field of a simulated grade. Unlike GradeField, it has nothing to save:
// the text lives in the simulation and goes away with it.
export function SimulatedField({
  id,
  name,
  max,
  text,
  error,
  onType,
}: {
  id: string;
  name: string;
  max: number;
  text: string;
  error?: string;
  onType: (text: string) => void;
}) {
  const errorId = `simulated-error-${id}`;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2">
        <Input
          aria-label={`Nota simulada de ${name}`}
          inputMode="decimal"
          autoComplete="off"
          maxLength={40}
          placeholder="sem nota"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className="w-28 border-link text-center tabular-nums"
          onChange={(event) => onType(event.currentTarget.value)}
        />
        {max !== 10 && <span className="text-sm text-muted-foreground">de {gradeInputText(max)}</span>}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}

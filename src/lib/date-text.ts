import { isRealDate } from "@/domain/calendar-date";

// Text of the date field (DateField): the student types "dd/mm/aaaa", the
// server receives "AAAA-MM-DD". Whether the date exists is still decided by
// isRealDate() / toDayNumber(), here and again on the server.

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const BR = /^(\d{2})\/(\d{2})\/(\d{4})$/;

// Puts the slashes while typing: "15032027" -> "15/03/2027". Keeps only
// digits (up to 8), so a typed or pasted slash never doubles. Never ends in
// a slash, so Backspace deletes digits instead of fighting the mask.
// A pasted ISO date ("2027-03-15") is converted instead of scrambled.
export function maskDateText(raw: string): string {
  const iso = ISO.exec(raw.trim());
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

// "15/03/2027" -> "2027-03-15", only for a date that exists.
export function brTextToIso(text: string): string | null {
  const match = BR.exec(text.trim());
  if (!match) return null;
  const iso = `${match[3]}-${match[2]}-${match[1]}`;
  return isRealDate(iso) ? iso : null;
}

// "2027-03-15" -> "15/03/2027". Anything else (what the student typed and
// the server refused) is shown as it came, so the typed text is not lost.
export function isoToBrText(value: string): string {
  const match = ISO.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

// What the form sends: the ISO date when the text is a real date, nothing
// when the field is empty, and otherwise the text itself, so the server
// answers "Informe uma data válida" instead of dropping it in silence.
export function dateFieldValue(text: string): string {
  if (text.trim() === "") return "";
  return brTextToIso(text) ?? text.trim();
}

// What is wrong with the typed text, in the words the server uses, or
// undefined. Empty is not a problem here: `required` and the server decide.
export function dateTextProblem(text: string, min?: string, max?: string): string | undefined {
  if (text.trim() === "") return undefined;
  const iso = brTextToIso(text);
  if (!iso) return "Data inválida. Use dd/mm/aaaa, por exemplo 15/03/2027.";
  if ((min && iso < min) || (max && iso > max)) {
    if (min && max) return `Escolha uma data dentro do semestre (${isoToBrText(min)} a ${isoToBrText(max)}).`;
    return min ? `Escolha uma data a partir de ${isoToBrText(min)}.` : `Escolha uma data até ${isoToBrText(max!)}.`;
  }
  return undefined;
}

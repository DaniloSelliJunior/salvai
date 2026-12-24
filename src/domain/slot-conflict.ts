import { toDayNumber } from "./calendar-date";
import type { TermPeriod } from "./generate-lessons";

// Conflicting schedule slots (docs/especificacao.md, section 8): same course, same
// weekday, hours that cross and validities that cross. They are refused on
// manual entry and marked on the AI review screen (stage 2, step 10);
// generateLessons() trusts that this check already ran.

export type SlotTimes = {
  courseId: string;
  weekday: number; // ISO 8601: 1 = Monday ... 7 = Sunday
  startTime: string; // "HH:MM"
  endTime: string;
  validFrom: string | null; // empty = from the term start
  validUntil: string | null; // empty = until the term end
};

// Inclusive day range of a validity, limited to the term. Null when nothing
// of it falls inside the term.
function validityInTerm(slot: SlotTimes, term: TermPeriod): [number, number] | null {
  const from = Math.max(toDayNumber(term.startDate), toDayNumber(slot.validFrom ?? term.startDate));
  const until = Math.min(toDayNumber(term.endDate), toDayNumber(slot.validUntil ?? term.endDate));
  return from <= until ? [from, until] : null;
}

export function slotsConflict(a: SlotTimes, b: SlotTimes, term: TermPeriod): boolean {
  if (a.courseId !== b.courseId || a.weekday !== b.weekday) return false;
  // "HH:MM" text compares like the time it holds. Strict comparison: hours
  // that only touch (08:00-10:00 and 10:00-12:00) do not conflict.
  if (!(a.startTime < b.endTime && b.startTime < a.endTime)) return false;
  const rangeA = validityInTerm(a, term);
  const rangeB = validityInTerm(b, term);
  if (!rangeA || !rangeB) return false;
  return rangeA[0] <= rangeB[1] && rangeB[0] <= rangeA[1];
}

// The first existing slot that conflicts with the candidate, if any.
export function findSlotConflict<T extends SlotTimes>(candidate: SlotTimes, existing: T[], term: TermPeriod): T | undefined {
  return existing.find((slot) => slotsConflict(candidate, slot, term));
}

const WEEKDAYS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday - 1] ?? `dia ${weekday}`;
}

const brDate = (iso: string) => iso.split("-").reverse().join("/");

// "de 05/10/2026 até o fim do semestre", or "o semestre inteiro".
export function describeValidity(slot: Pick<SlotTimes, "validFrom" | "validUntil">): string {
  if (!slot.validFrom && !slot.validUntil) return "o semestre inteiro";
  const from = slot.validFrom ? `de ${brDate(slot.validFrom)}` : "do início do semestre";
  const until = slot.validUntil ? `até ${brDate(slot.validUntil)}` : "até o fim do semestre";
  return `${from} ${until}`;
}

// "terça, 08:00–10:00": how a button says which slot of the list it is for.
// The validity comes in only when there is one: after a change from a date,
// two slots may have the same day and hours.
export function slotName(slot: Omit<SlotTimes, "courseId">): string {
  if (slot.validFrom || slot.validUntil) return describeSlot(slot);
  return `${weekdayName(slot.weekday)}, ${slot.startTime}–${slot.endTime}`;
}

// "terça, 08:00–10:00, de 05/10/2026 até o fim do semestre": what the user
// needs to find the slot that conflicts.
export function describeSlot(slot: Omit<SlotTimes, "courseId">): string {
  return `${weekdayName(slot.weekday)}, ${slot.startTime}–${slot.endTime}, ${describeValidity(slot)}`;
}

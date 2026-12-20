import { fromDayNumber, toDayNumber } from "./calendar-date";
import { generateLessons, type ScheduleSlotInput, type TermPeriod } from "./generate-lessons";
import { describeSlot, findSlotConflict } from "./slot-conflict";

// Changing a class from a date on (AGENTS.md, section 8, and stage 2, step
// 12). One slot becomes two: the old one valid until the day before, the new
// one valid from that date. So the day of the change has only the new lesson.
// Pure: the database write (replaceSlotFrom) and the preview in the dialog
// both use it, so the screen never promises something else.

export type SlotChange = {
  validFrom: string; // the date of the change
  weekday: number;
  startTime: string;
  endTime: string;
  location: string | null;
};

export type SlotChangeRefusal = {
  ok: false;
  reason: "first_day" | "before_start" | "after_end" | "unchanged" | "conflict";
  field: "validFrom" | "form"; // where the form shows the message
  message: string;
};

export type SlotChangePlan = {
  ok: true;
  oldValidUntil: string; // the day before the change
  // The new slot; it inherits the end of validity of the old one.
  next: SlotChange & { validUntil: string | null };
};

const brDate = (iso: string) => iso.split("-").reverse().join("/");

// `others`: the other slots of the course. The old slot must not be there:
// once shortened, it ends before the new one starts.
export function planSlotChange(
  slot: ScheduleSlotInput,
  change: SlotChange,
  others: readonly ScheduleSlotInput[],
  term: TermPeriod,
): SlotChangePlan | SlotChangeRefusal {
  const day = toDayNumber(change.validFrom);
  const first = Math.max(toDayNumber(term.startDate), toDayNumber(slot.validFrom ?? term.startDate));
  const last = Math.min(toDayNumber(term.endDate), toDayNumber(slot.validUntil ?? term.endDate));
  const refuse = (reason: SlotChangeRefusal["reason"], field: SlotChangeRefusal["field"], message: string) =>
    ({ ok: false, reason, field, message }) as const;

  if (day === first)
    return refuse("first_day", "validFrom", "Este é o primeiro dia deste horário: não sobra nada do antigo. Use Editar.");
  if (day < first)
    return refuse("before_start", "validFrom", `Este horário só começa em ${brDate(fromDayNumber(first))}. Escolha uma data depois dessa.`);
  if (day > last)
    return refuse("after_end", "validFrom", `Este horário vale só até ${brDate(fromDayNumber(last))}. Escolha uma data até esse dia.`);

  if (
    change.weekday === slot.weekday &&
    change.startTime === slot.startTime &&
    change.endTime === slot.endTime &&
    change.location === slot.location
  )
    return refuse("unchanged", "form", "Nada mudou: escolha outro dia da semana, outras horas ou outro local.");

  const next = { ...change, validUntil: slot.validUntil };
  const conflict = findSlotConflict({ courseId: slot.courseId, ...next }, [...others], term);
  if (conflict)
    return refuse(
      "conflict",
      "form",
      `Conflita com um horário já cadastrado nesta disciplina: ${describeSlot(conflict)}. Mude o dia, as horas ou a data da troca.`,
    );

  return { ok: true, oldValidUntil: fromDayNumber(day - 1), next };
}

export type SlotChangePreview = SlotChangePlan & { keptLessons: number; newLessons: number };

// The same plan with the number of lessons on each side, counted by
// generateLessons(): the rule that will create them.
export function previewSlotChange(
  slot: ScheduleSlotInput,
  change: SlotChange,
  others: readonly ScheduleSlotInput[],
  term: TermPeriod,
  holidays: readonly string[],
): SlotChangePreview | SlotChangeRefusal {
  const plan = planSlotChange(slot, change, others, term);
  if (!plan.ok) return plan;
  const lessons = (part: ScheduleSlotInput) => generateLessons(term, [part], holidays).length;
  return {
    ...plan,
    keptLessons: lessons({ ...slot, validUntil: plan.oldValidUntil }),
    newLessons: lessons({ ...slot, ...plan.next }),
  };
}

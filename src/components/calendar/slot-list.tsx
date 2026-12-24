import { Clock } from "lucide-react";
import { deleteSlotAction, replaceSlotAction, updateSlotAction } from "@/actions/calendar";
import { SlotChangeDialog } from "@/components/calendar/slot-change-dialog";
import { SlotDialog } from "@/components/calendar/slot-dialog";
import { DeleteButton } from "@/components/forms/delete-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ItemList, ItemRow, RowActions } from "@/components/layout/item-list";
import type { SlotWithLessons } from "@/db/calendar";
import { describeValidity, slotName, weekdayName } from "@/domain/slot-conflict";
import { pluralize } from "@/lib/format";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

type Period = { startDate: string; endDate: string };

export function SlotList({
  courseId,
  slots,
  term,
  holidays,
}: {
  courseId: string;
  slots: SlotWithLessons[];
  term: Period;
  holidays: string[]; // dates, for the lesson counts in the change preview
}) {
  if (slots.length === 0) {
    return (
      <EmptyState
        compact
        title="Nenhum horário cadastrado"
        description='Use "Adicionar horário" para cada aula da semana; as aulas do semestre aparecem sozinhas.'
      />
    );
  }
  return (
    <ItemList label="Horários da disciplina">
      {slots.map((slot) => (
        <ItemRow
          key={slot.id}
          icon={<Clock />}
          title={`${capitalize(weekdayName(slot.weekday))} · ${slot.startTime}–${slot.endTime}`}
          details={[slot.location, describeValidity(slot), pluralize(slot.lessonCount, "aula", "aulas")]
            .filter(Boolean)
            .join(" · ")}
          action={
            <RowActions ownLine>
              <SlotDialog action={updateSlotAction.bind(null, courseId, slot.id)} term={term} slot={slot} />
              <SlotChangeDialog
                action={replaceSlotAction.bind(null, courseId, slot.id)}
                term={term}
                slot={slot}
                others={slots.filter((other) => other.id !== slot.id)}
                holidays={holidays}
              />
              <DeleteButton
                action={deleteSlotAction.bind(null, courseId, slot.id)}
                what="horário"
                name={`horário de ${slotName(slot)}`}
                description={`Sai o horário de ${weekdayName(slot.weekday)}, ${slot.startTime}–${slot.endTime} (${describeValidity(slot)})${
                  slot.lessonCount > 0 ? `, junto com ${pluralize(slot.lessonCount, "aula gerada", "aulas geradas")} a partir dele` : ""
                }.`}
              />
            </RowActions>
          }
        />
      ))}
    </ItemList>
  );
}

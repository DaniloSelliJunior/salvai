import { Clock } from "lucide-react";
import { deleteSlotAction } from "@/actions/calendar";
import { DeleteButton } from "@/components/forms/delete-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ItemList, ItemRow } from "@/components/layout/item-list";
import type { SlotWithLessons } from "@/db/calendar";
import { describeValidity, weekdayName } from "@/domain/slot-conflict";
import { pluralize } from "@/lib/format";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function SlotList({ courseId, slots }: { courseId: string; slots: SlotWithLessons[] }) {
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
            <DeleteButton
              action={deleteSlotAction.bind(null, courseId, slot.id)}
              what="horário"
              description={`Sai o horário de ${weekdayName(slot.weekday)}, ${slot.startTime}–${slot.endTime} (${describeValidity(slot)})${
                slot.lessonCount > 0 ? `, junto com ${pluralize(slot.lessonCount, "aula gerada", "aulas geradas")} a partir dele` : ""
              }.`}
            />
          }
        />
      ))}
    </ItemList>
  );
}

import { CalendarOff } from "lucide-react";
import { deleteHolidayAction } from "@/actions/calendar";
import { DeleteButton } from "@/components/forms/delete-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ItemList, ItemRow } from "@/components/layout/item-list";
import type { Holiday } from "@/db/calendar";
import { formatIsoDateWithWeekday } from "@/lib/format";

export function HolidayList({ termId, holidays }: { termId: string; holidays: Holiday[] }) {
  if (holidays.length === 0) {
    return (
      <EmptyState
        compact
        title="Nenhum feriado cadastrado"
        description="Sem calendário acadêmico, os feriados entram à mão. As aulas desses dias saem sozinhas."
      />
    );
  }
  return (
    <ItemList label="Feriados do semestre">
      {holidays.map((holiday) => (
        <ItemRow
          key={holiday.id}
          icon={<CalendarOff />}
          title={holiday.title}
          details={formatIsoDateWithWeekday(holiday.date)}
          action={
            <DeleteButton
              action={deleteHolidayAction.bind(null, termId, holiday.id)}
              what="feriado"
              description={`"${holiday.title}" sai, e as aulas de ${formatIsoDateWithWeekday(holiday.date)} voltam.`}
            />
          }
        />
      ))}
    </ItemList>
  );
}

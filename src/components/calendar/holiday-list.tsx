import { CalendarOff } from "lucide-react";
import { deleteHolidayAction, updateHolidayAction } from "@/actions/calendar";
import { HolidayDialog } from "@/components/calendar/holiday-dialog";
import { DeleteButton } from "@/components/forms/delete-button";
import { EmptyState } from "@/components/layout/empty-state";
import { ItemList, ItemRow, RowActions } from "@/components/layout/item-list";
import type { Holiday } from "@/db/calendar";
import { formatIsoDateWithWeekday, holidayName } from "@/lib/format";

export function HolidayList({
  termId,
  holidays,
  term,
}: {
  termId: string;
  holidays: Holiday[];
  term: { startDate: string; endDate: string };
}) {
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
            <RowActions>
              <HolidayDialog action={updateHolidayAction.bind(null, termId, holiday.id)} term={term} holiday={holiday} />
              <DeleteButton
                action={deleteHolidayAction.bind(null, termId, holiday.id)}
                what="feriado"
                name={holidayName(holiday)}
                description={`"${holiday.title}" sai, e as aulas de ${formatIsoDateWithWeekday(holiday.date)} voltam.`}
              />
            </RowActions>
          }
        />
      ))}
    </ItemList>
  );
}

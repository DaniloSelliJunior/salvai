import { CalendarOff } from "lucide-react";
import { addNationalHolidaysAction, createHolidayAction, deleteHolidayAction, updateHolidayAction } from "@/actions/calendar";
import { HolidayDialog } from "@/components/calendar/holiday-dialog";
import { type NationalHolidayOption, NationalHolidaysDialog } from "@/components/calendar/national-holidays-dialog";
import { DeleteButton } from "@/components/forms/delete-button";
import type { Holiday } from "@/db/calendar";
import { formatDayMonth, formatIsoDateWithWeekday, holidayName } from "@/lib/format";

// "Feriados e dias sem aula", at the top of the Calendar, in the "sem aula"
// color (docs/especificacao.md, section 16): each holiday is a tag with the same edit and
// remove dialogs as before.
export function HolidayBox({
  termId,
  holidays,
  national,
  term,
}: {
  termId: string;
  holidays: Holiday[];
  national: NationalHolidayOption[];
  term: { startDate: string; endDate: string };
}) {
  return (
    <section
      aria-labelledby="feriados-titulo"
      className="rounded-[18px] border-2 border-no-class-edge bg-no-class px-4 py-3.5 text-no-class-text"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-no-class-icon text-on-solid">
          <CalendarOff className="size-5" aria-hidden />
        </span>
        <div className="min-w-44 flex-1">
          <h2 id="feriados-titulo" className="text-base font-extrabold">
            Feriados e dias sem aula
          </h2>
          <p className="text-sm">Estes dias ficam sem aula no calendário abaixo.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <HolidayDialog action={createHolidayAction.bind(null, termId)} term={term} />
          {national.length > 0 && (
            <NationalHolidaysDialog
              action={addNationalHolidaysAction.bind(null, termId)}
              holidays={national}
              label="Feriados nacionais"
            />
          )}
        </div>
      </div>
      {holidays.length === 0 ? (
        <p className="mt-3 text-sm">Nenhum feriado cadastrado. As aulas dos feriados saem sozinhas.</p>
      ) : (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Feriados do semestre">
          {holidays.map((holiday) => (
            <li
              key={holiday.id}
              className="flex items-center gap-1 rounded-[12px] border-2 border-no-class-edge bg-surface py-0.5 pr-0.5 pl-3 text-sm"
            >
              <CalendarOff className="size-4 shrink-0 text-no-class-icon" aria-hidden />
              <span className="ml-1">
                <span className="tabular-nums">{formatDayMonth(holiday.date)}</span> · {holiday.title}
              </span>
              <HolidayDialog action={updateHolidayAction.bind(null, termId, holiday.id)} term={term} holiday={holiday} />
              <DeleteButton
                action={deleteHolidayAction.bind(null, termId, holiday.id)}
                what="feriado"
                name={holidayName(holiday)}
                description={`"${holiday.title}" sai, e as aulas de ${formatIsoDateWithWeekday(holiday.date)} voltam.`}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

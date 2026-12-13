import { fromDayNumber, toDayNumber } from "./calendar-date";

// National holidays of Brazil, for the "Adicionar feriados nacionais" button
// on the term page. Fixed dates by law (Lei 662/1949 and later ones; 20/11
// since Lei 14.759/2023, from 2024 on) and the ones that move with Easter.
// Carnaval and Corpus Christi are "ponto facultativo" nationally (federal
// decree each year), not legal holidays: they are offered, unchecked,
// because many universities have no classes on them.

export type NationalHoliday = {
  date: string; // "YYYY-MM-DD"
  title: string;
  optional: boolean; // ponto facultativo
};

// Easter Sunday in the Gregorian calendar (anonymous algorithm, also known as
// Meeus/Jones/Butcher). Integer arithmetic only, no Date.
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const FIXED: { monthDay: string; title: string; since?: number }[] = [
  { monthDay: "01-01", title: "Confraternização Universal" },
  { monthDay: "04-21", title: "Tiradentes" },
  { monthDay: "05-01", title: "Dia do Trabalho" },
  { monthDay: "09-07", title: "Independência do Brasil" },
  { monthDay: "10-12", title: "Nossa Senhora Aparecida" },
  { monthDay: "11-02", title: "Finados" },
  { monthDay: "11-15", title: "Proclamação da República" },
  { monthDay: "11-20", title: "Dia Nacional de Zumbi e da Consciência Negra", since: 2024 },
  { monthDay: "12-25", title: "Natal" },
];

// Days from Easter Sunday.
const MOVING: { offset: number; title: string; optional: boolean }[] = [
  { offset: -48, title: "Carnaval (segunda-feira)", optional: true },
  { offset: -47, title: "Carnaval (terça-feira)", optional: true },
  { offset: -2, title: "Sexta-feira Santa", optional: false },
  { offset: 60, title: "Corpus Christi", optional: true },
];

export function brazilianHolidays(year: number): NationalHoliday[] {
  const easter = toDayNumber(easterSunday(year));
  const fixed = FIXED.filter((holiday) => !holiday.since || year >= holiday.since).map((holiday) => ({
    date: `${year}-${holiday.monthDay}`,
    title: holiday.title,
    optional: false,
  }));
  const moving = MOVING.map((holiday) => ({
    date: fromDayNumber(easter + holiday.offset),
    title: holiday.title,
    optional: holiday.optional,
  }));
  return [...fixed, ...moving].sort((a, b) => a.date.localeCompare(b.date));
}

// The ones inside a period (both ends included), across years.
export function brazilianHolidaysBetween(startDate: string, endDate: string): NationalHoliday[] {
  const first = Number(startDate.slice(0, 4));
  const last = Number(endDate.slice(0, 4));
  const result: NationalHoliday[] = [];
  for (let year = first; year <= last; year++) {
    result.push(...brazilianHolidays(year).filter((h) => h.date >= startDate && h.date <= endDate));
  }
  return result;
}

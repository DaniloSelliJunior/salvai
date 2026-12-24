// Calendar dates ("YYYY-MM-DD", no time) as plain day counts, without Date.
// A Date always carries a time and a time zone: in Brazil, new Date("2026-08-03")
// is 21:00 of 02/08, so the lesson would land one day early. Counting days
// with integers avoids the problem entirely.
//
// Conversion from Howard Hinnant's "days_from_civil" and "civil_from_days"
// (proleptic Gregorian calendar; day 0 is 1970-01-01).

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Days since 1970-01-01. Throws on anything that is not a real date,
// such as "2026-02-30" or "2026-8-3".
export function toDayNumber(iso: string): number {
  const match = ISO_DATE.exec(iso);
  if (!match) throw new Error(`Data inválida: "${iso}" (use AAAA-MM-DD).`);
  const [year, month, day] = match.slice(1).map(Number);
  const days = daysFromCivil(year, month, day);
  if (fromDayNumber(days) !== iso) throw new Error(`Data inválida: "${iso}".`);
  return days;
}

// True for a "YYYY-MM-DD" date that exists. The CHECK in SQLite only looks
// at the shape and would accept 2026-02-30, so every date goes through this
// before reaching the database (docs/especificacao.md, section 4).
export function isRealDate(value: string): boolean {
  try {
    toDayNumber(value);
    return true;
  } catch {
    return false;
  }
}

export function fromDayNumber(days: number): string {
  const shifted = days + 719468;
  const era = Math.floor(shifted / 146097);
  const dayOfEra = shifted - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthIndex = Math.floor((5 * dayOfYear + 2) / 153); // 0 = March
  const day = dayOfYear - Math.floor((153 * monthIndex + 2) / 5) + 1;
  const month = monthIndex < 10 ? monthIndex + 3 : monthIndex - 9;
  const year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);
  const pad = (n: number, size: number) => String(n).padStart(size, "0");
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

// ISO 8601 weekday: 1 = Monday ... 7 = Sunday. 1970-01-01 was a Thursday (4).
export function isoWeekday(days: number): number {
  return ((((days + 3) % 7) + 7) % 7) + 1;
}

function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const dayOfEra = yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
  return era * 146097 + dayOfEra - 719468;
}

import { isRealDate } from "./calendar-date";
import type { TermPeriod } from "./generate-lessons";

// Values the AI copies as they are written in the file (times, dates,
// weights, workload), turned into data only when the text is unambiguous. Anything
// else stays unrecognized, and the draft marks [!] with the original text in
// view (docs/especificacao.md, section 11.2).

const pad = (value: number) => String(value).padStart(2, "0");

// "08:00", "8:00", "8h", "8h30", "08h00" -> "HH:MM". Null for anything else
// ("25:00", "8", "manhã").
export function parseTimeText(text: string): string | null {
  const value = text.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(value) ?? /^(\d{1,2})\s*h\s*(\d{2})?$/i.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? "0");
  if (hours > 23 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

export type DateReading = { kind: "date"; date: string; outsideTerm: boolean } | { kind: "unrecognized" };

const yearOf = (iso: string) => Number(iso.slice(0, 4));
const inside = (date: string, term: TermPeriod) => date >= term.startDate && date <= term.endDate;

// One date inside the text: "2026-10-02", "02/10/2026", "2/10" or "02.10",
// possibly with words around it ("qua, 02/10"). A two-digit year ("02/10/26")
// and two different dates ("02/10 a 06/10") are not taken.
const DATE_IN_TEXT = /(?<![\d/.-])(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?)(?![\d]|[/.-]\d)/g;

// Without a year, the date gets the year that puts it inside the term (a
// term may cross the new year). When no year does, it gets the year of the
// term start and is reported as outside the term, never dropped.
function withYear(day: number, month: number, year: number | null, term: TermPeriod): string | null {
  const iso = (y: number) => `${y}-${pad(month)}-${pad(day)}`;
  if (year !== null) return isRealDate(iso(year)) ? iso(year) : null;
  for (let y = yearOf(term.startDate); y <= yearOf(term.endDate); y++) {
    if (isRealDate(iso(y)) && inside(iso(y), term)) return iso(y);
  }
  const fallback = iso(yearOf(term.startDate));
  return isRealDate(fallback) ? fallback : null;
}

export function parseDateText(text: string, term: TermPeriod): DateReading {
  const found = new Set<string>();
  for (const match of text.matchAll(DATE_IN_TEXT)) {
    const date = match[1]
      ? withYear(Number(match[3]), Number(match[2]), Number(match[1]), term)
      : withYear(Number(match[4]), Number(match[5]), match[6] ? Number(match[6]) : null, term);
    if (date === null) return { kind: "unrecognized" }; // "31/02"
    found.add(date);
  }
  if (found.size !== 1) return { kind: "unrecognized" };
  const [date] = found;
  return { kind: "date", date, outsideTerm: !inside(date, term) };
}

export type WeightReading =
  | { kind: "weight"; fraction: number }
  | { kind: "invalid" } // 0% or more than 100%
  | { kind: "unrecognized" };

// Only the unambiguous forms: a percentage ("30%", "30 %", "12,5%") or a
// fraction below 1 ("0,3", "0.3"). Around them, only the words that do not
// change the value: "peso" before ("peso 30%", "Peso: 0,3") and, after a
// percentage, "da média final" or "da nota final" ("40% da média final").
// "peso 3", "3,0 pontos" and a bare "30" depend on the rest of the plan, and
// "10% da nota do projeto" weighs inside a project, not in the final average:
// the student fills those in.
const WEIGHT_PREFIX = /^peso\s*:?\s*/i;
const PERCENT_SUFFIX = /\s+d[ao]\s+(?:m[ée]dia|nota)(?:\s+final)?$/i;

export function parseWeightText(text: string): WeightReading {
  const value = text.trim().replace(WEIGHT_PREFIX, "");
  const percent = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(value.replace(PERCENT_SUFFIX, ""));
  const fraction = /^0[.,]\d+$/.exec(value);
  let result: number;
  if (percent) result = Number(percent[1].replace(",", ".")) / 100;
  else if (fraction) result = Number(value.replace(",", "."));
  else return { kind: "unrecognized" };
  if (!(result > 0 && result <= 1)) return { kind: "invalid" };
  // 0.125 stays 0.125 instead of 0.12500000000000003.
  return { kind: "weight", fraction: Math.round(result * 1e6) / 1e6 };
}

// Weights that only mean something together: "3" and "2", "peso 1" and "peso
// 2", or "30 pontos" and "70 pontos". Each one becomes its share of the sum.
// Null unless there are two or more, all numbers written the same way.
const RELATIVE_WEIGHT = /^(?:pesos?\s*:?\s*)?(\d+(?:[.,]\d+)?)\s*(p(?:on)?tos?\.?|pts?\.?)?$/i;

export type RelativeWeights = { fractions: number[]; sum: number; points: boolean };

export function parseRelativeWeights(texts: readonly (string | null)[]): RelativeWeights | null {
  const read = texts.map((text) => (text === null ? null : RELATIVE_WEIGHT.exec(text.trim())));
  if (read.length < 2 || read.some((match) => match === null)) return null;
  const numbers = read.map((match) => Number(match![1].replace(",", ".")));
  const points = read.map((match) => match![2] !== undefined);
  if (new Set(points).size > 1 || numbers.some((number) => number <= 0)) return null;
  // Already fractions of the whole ("0,3" and "0,7"): parseWeightText() reads them.
  if (!points[0] && numbers.every((number) => number < 1)) return null;
  const sum = Number(numbers.reduce((total, number) => total + number, 0).toFixed(6));
  return { fractions: numbers.map((number) => number / sum), sum, points: points[0] };
}

export type WorkloadReading = { kind: "workload"; hours: number } | { kind: "unrecognized" };

// The workload of a course in whole hours: "60 h", "60h", "60 horas", "60
// horas-aula" ("hora/aula" and "h/a" too), with or without "carga horária
// (total)" before. An hora-aula counts as a full clock hour (docs/especificacao.md,
// section 9, "Presença"). Credits ("4 créditos"), a bare "60", hours per week
// and sums ("40 h + 20 h") depend on the rest of the plan: not recognized.
const WORKLOAD = /^(?:carga\s+hor[áa]ria(?:\s+total)?\s*:?\s*)?(\d{1,4})\s*(?:horas?|hs?)(?:\s*[-\u2010-\u2013/\s]\s*a(?:ulas?)?)?\.?$/i;

export function parseWorkloadText(text: string): WorkloadReading {
  const hours = Number(WORKLOAD.exec(text.trim())?.[1] ?? 0);
  return hours > 0 ? { kind: "workload", hours } : { kind: "unrecognized" };
}

export type MinimumAttendanceReading =
  // `absences`: the percentage of absences written, when the minimum was
  // computed from it (100 - absences); null when the minimum itself was written.
  { kind: "attendance"; percent: number; absences: number | null } | { kind: "unrecognized" };

const PERCENTAGE = /(?<![\d.,])(\d{1,3}(?:[.,]\d+)?)\s*(?:%|por\s+cento)/g;
const PRESENCE = /\b(?:frequencia|presenca|assiduidade|comparec)\w*/g;
const ABSENCE = /\b(?:falt(?:a|as|ar|arem|ou)|ausencias?|ausentes?)\b/g;
// Below half, a "minimum attendance" is a misread sentence ("reprovado por
// falta quem não tiver 75% das aulas" would give 25%).
const LEAST_ATTENDANCE = 50;

// The minimum attendance in the text copied from the plan: "frequência mínima
// de 75%" is 75, "mais de 25% de faltas" is 100 - 25. Each percentage is about
// the closest word (presence or absence) of its sentence, and all of them must
// give the same minimum. Hours, sums and texts without a percentage are not
// recognized.
export function parseMinimumAttendanceText(text: string): MinimumAttendanceReading {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const found: { percent: number; absences: number | null }[] = [];
  // A sentence ends at ";", at a line break or at a period not inside a number.
  for (const sentence of plain.split(/[;\n]|\.(?!\d)/)) {
    for (const match of sentence.matchAll(PERCENTAGE)) {
      const value = Number(match[1].replace(",", "."));
      const start = match.index;
      const distance = (words: RegExp) =>
        Math.min(
          ...[...sentence.matchAll(words)].map((word) =>
            word.index < start ? start - word.index - word[0].length : word.index - start - match[0].length,
          ),
        );
      const [presence, absence] = [distance(PRESENCE), distance(ABSENCE)];
      if (presence === absence) return { kind: "unrecognized" }; // neither word: both are Infinity
      const read =
        presence < absence
          ? { percent: value, absences: null }
          : { percent: Math.round((100 - value) * 100) / 100, absences: value };
      if (read.percent < LEAST_ATTENDANCE || read.percent > 100) return { kind: "unrecognized" };
      found.push(read);
    }
  }
  const [first] = found;
  if (!first || found.some((read) => read.percent !== first.percent)) return { kind: "unrecognized" };
  // Written as a minimum somewhere: nothing was computed.
  return { kind: "attendance", percent: first.percent, absences: found.some((read) => read.absences === null) ? null : first.absences };
}

// ---- The grading rule ("Propor regra com IA") ----

// Numbers of their own in a text: not the 1 of "P1", not a percentage. Null
// when there is a percentage, because it is not a grade.
function loneNumbers(text: string): number[] | null {
  if (/\d\s*%/.test(text)) return null;
  return [...text.matchAll(/(?<![\p{L}\d.,])\d+(?:[.,]\d+)?(?![\p{L}\d])/gu)].map(([n]) => Number(n.replace(",", ".")));
}

// The highest grade: "0 a 10", "nota de 0 a 100", "até 10", "10 pontos".
const MAX_ONLY = /^(?:notas?\s+)?(?:m[áa]xima\s*:?\s*|(?:de\s+)?at[ée]\s+)?\d+(?:[.,]\d+)?(?:\s+pontos)?$/i;

export function parseScaleText(text: string): number | null {
  const value = text.replace(/\([^)]*\)/g, " ").trim(); // "0 (zero) a 10 (dez)"
  const numbers = loneNumbers(value) ?? [];
  const max = numbers.length === 2 && numbers[0] === 0 ? numbers[1] : MAX_ONLY.test(value) ? numbers[0] : 0;
  return max > 0 ? max : null;
}

// A grade or an average: "6,0", "média 5", "maior ou igual a 6,0". Two
// numbers ("5,0 ou 6,0") or a percentage are not taken.
export function parseGradeValueText(text: string): number | null {
  const numbers = loneNumbers(text);
  return numbers?.length === 1 ? numbers[0] : null;
}

const NUMBER_WORDS: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5 };

// How many of the lowest grades leave: "2", "a menor nota é descartada",
// "as duas menores notas". "As menores notas" does not say how many.
export function parseDropText(text: string): number | null {
  const words = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().split(/[^\p{L}\d.,]+/u);
  const counts = words.flatMap((word) => (/^\d+$/.test(word) ? [Number(word)] : Object.hasOwn(NUMBER_WORDS, word) ? [NUMBER_WORDS[word]] : []));
  const single = words.includes("menor") || words.includes("pior");
  if (counts.length === 0) return single ? 1 : null;
  if (counts.length > 1 || counts[0] === 0 || (single && counts[0] !== 1)) return null;
  return counts[0];
}

// Which term the app opens by default (docs/especificacao.md, section 7, "Semestre atual"):
// 1. the term whose period contains today;
// 2. if several do (overlap is allowed), the one that started last;
// 3. if none does, the one that started last among all.
// Dates are "YYYY-MM-DD" text, which sorts like the dates themselves.

type TermPeriod = { startDate: string; endDate: string };

export function pickCurrentTerm<T extends TermPeriod>(
  terms: readonly T[],
  today: string,
): T | undefined {
  const latestStart = (list: readonly T[]) =>
    list.reduce<T | undefined>(
      (best, term) => (!best || term.startDate > best.startDate ? term : best),
      undefined,
    );
  const containing = terms.filter(
    (term) => term.startDate <= today && today <= term.endDate,
  );
  return latestStart(containing) ?? latestStart(terms);
}

// Today in the computer's time zone, as "YYYY-MM-DD". Not toISOString(),
// which is UTC: at 22:00 in Brazil it already says tomorrow.
export function localIsoDate(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// Key used to compare names for uniqueness. The screen keeps showing the
// original name; only this key goes into the unique indexes.
//
// "  Cálculo I " -> "calculo i"
export function nameKey(name: string): string {
  return name
    .trim()
    .normalize("NFD") // splits "á" into "a" + combining accent
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

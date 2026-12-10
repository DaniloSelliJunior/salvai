// Short label shown inside the course badge (menu, cards, page header), so
// two courses with similar colors are still told apart.
//
// "Projeto e Análise de Algoritmos"              -> "PAA"
// "Arquitetura e Organização de Computadores 2"  -> "AOC2"
// "Cálculo I"                                    -> "CI"
// "Cálculo"                                      -> "CA"

// Connecting words that do not get a letter.
const SKIP = new Set(["e", "de", "da", "do", "das", "dos", "a", "o", "as", "os", "em", "para", "com", "na", "no"]);
const MAX = 4;

export function courseInitials(name: string): string {
  const words = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const kept = words.filter((word) => !SKIP.has(word.toLowerCase()));
  const source = kept.length > 0 ? kept : words;
  if (source.length === 0) return "?";
  if (source.length === 1) return source[0].slice(0, 2).toUpperCase();

  // Numbers and roman numerals stay whole: "Computadores 2" gives "2" and
  // "Cálculo II" gives "II" (taking only the first letter would turn "II"
  // into "I"). Roman numerals only count when written in capitals.
  const parts = source.map((word) =>
    /^\d+$/.test(word) || /^[IVX]+$/.test(word) ? word : word[0],
  );
  return parts.join("").toUpperCase().slice(0, MAX);
}

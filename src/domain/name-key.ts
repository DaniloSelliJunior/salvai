// Names typed by the user (terms, courses) are stored twice:
// - `name`: what the screen shows, without spaces at the ends;
// - `nameKey`: used only by the unique indexes, so spelling variants of the
//   same name collide.
//
// "  Cálculo   I " -> name "Cálculo   I", nameKey "calculo i"

export function nameKey(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ") // repeated inner spaces count as one
    .normalize("NFD") // splits "á" into "a" + combining accent
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

// Every write of a name goes through here, so `name` and `nameKey` never
// disagree.
export function nameFields(name: string): { name: string; nameKey: string } {
  return { name: name.trim(), nameKey: nameKey(name) };
}

// jsdom has no layout, so it cannot measure a cut on a phone. This checks the
// cause instead: a CSS grid without explicit columns is as wide as its
// longest line, and a long course name pushed the page to the side. Returns
// the grids between `element` and `root` (included) that could do that.
export function contentSizedGrids(element: Element, root: Element): string[] {
  const found: string[] = [];
  for (let e: Element | null = element.parentElement; e; e = e.parentElement) {
    const classes = [...e.classList];
    if (classes.includes("grid") && !classes.some((name) => name.startsWith("grid-cols-"))) found.push(e.className);
    if (e === root) break;
  }
  return found;
}

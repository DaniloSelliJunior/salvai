import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, expectToFit, test } from "../../tests/browser/app";
import { TODAY, fillTerm } from "./term";

// The images of the README (docs/img), from the built app with an invented
// term in a temporary folder. The provider is the demo one, and nothing here
// asks for a reading.

const NOW = `${TODAY}T09:00:00-03:00`;
const FOLDER = path.join(process.cwd(), "docs/img");

test.use({
  settings: {
    NODE_OPTIONS: `--require ${JSON.stringify(path.join(__dirname, "clock.cjs"))}`,
    SALVAI_PRINTS_NOW: NOW,
    TZ: "America/Sao_Paulo",
  },
});

// Each image ends where something ends: no line cut in half. `from` (default:
// the top of the page) and `until` are the first and the last thing in it.
async function print(page: Page, name: string, { from, until, margin = 24 }: { from?: Locator; until: Locator; margin?: number }) {
  await page.evaluate(() => document.fonts.ready);
  await expectToFit(page);
  const box = (target: Locator) =>
    target.evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top: Math.round(top + window.scrollY), bottom: Math.round(bottom + window.scrollY) };
    });
  const start = from ? (await box(from)).top - 16 : 0;
  const end = (await box(until)).bottom + margin;
  await page.setViewportSize({ width: page.viewportSize()!.width, height: end - start });
  await page.evaluate((top) => window.scrollTo(0, top), start);
  await page.waitForTimeout(500); // what follows the size of the window settles
  await page.screenshot({ path: path.join(FOLDER, `${name}.png`), animations: "disabled", caret: "hide" });
}

const lesson = (page: Page, day: string) =>
  page.getByRole("list", { name: "Aulas até hoje" }).getByRole("listitem").filter({ hasText: day });

test.describe("computador", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("prints a 1280 px", async ({ page, app }) => {
    const urls = await fillTerm(app.folder);
    await page.clock.setFixedTime(new Date(NOW));

    await page.goto(urls.calendar);
    await expect(page.getByText("12/10 a 18/10").first()).toBeVisible();
    await print(page, "calendario", { until: page.getByRole("table") });

    await page.goto(urls.course);
    await expect(page.getByRole("heading", { name: "Aula de hoje" })).toBeVisible();
    await print(page, "disciplina", { until: page.getByRole("region", { name: "Próximas avaliações" }) });

    await page.goto(`${urls.course}/grades`);
    await expect(page.getByText("Média parcial (só o que já tem nota)")).toBeVisible();
    await print(page, "notas", { until: page.getByRole("table", { name: "Avaliações e notas" }), margin: 12 });

    await page.goto(`${urls.course}/attendance`);
    await expect(page.getByRole("button", { name: "Marcar as 2 como Fui" })).toBeVisible();
    await print(page, "presenca", { until: lesson(page, "30/09"), margin: 0 });

    await page.goto(`${urls.course}/grades/rule`);
    await expect(page.getByText("Pesos somam 100%")).toBeVisible();
    const components = page.getByRole("region", { name: "Componentes da média" });
    await print(page, "regra", { from: components, until: components });

    await page.goto(urls.review);
    await expect(page.getByText("Tudo conferido")).toBeVisible();
    await page.waitForTimeout(2000); // the PDF viewer of Chrome says nothing when it is ready
    await print(page, "revisao", {
      from: page.getByRole("list", { name: "Avaliações lidas" }),
      until: page.getByRole("button", { name: "Confirmar 4 itens e a regra" }),
      margin: 44,
    });
  });
});

test.describe("celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });

  test("prints a 390 px", async ({ page, app }) => {
    const urls = await fillTerm(app.folder);
    await page.clock.setFixedTime(new Date(NOW));

    await page.goto(urls.calendar);
    await expect(page.getByText("12/10 a 18/10").first()).toBeVisible();
    await print(page, "celular-calendario", {
      from: page.getByRole("link", { name: "Semana", exact: true }),
      until: page.getByRole("listitem").filter({ hasText: "Qui 15/10" }).first(),
      margin: 0,
    });

    await page.goto(`${urls.course}/grades`);
    await expect(page.getByText("Média parcial (só o que já tem nota)")).toBeVisible();
    await print(page, "celular-notas", { until: page.getByRole("button", { name: "Simular nota" }), margin: 44 });

    await page.goto(`${urls.course}/attendance`);
    await expect(page.getByRole("button", { name: "Marcar as 2 como Fui" })).toBeVisible();
    await print(page, "celular-presenca", { until: page.getByRole("button", { name: "Marcar as 2 como Fui" }), margin: 32 });
  });
});

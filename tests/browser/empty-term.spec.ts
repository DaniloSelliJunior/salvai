import { acceptPrivacy, button, createTerm, expect, expectToFit, pdf, test } from "./app";

test("semestre vazio: o print do horário cria as disciplinas e as aulas", async ({ page }) => {
  await createTerm(page);
  const term = page.url();
  await expect(page.getByText("Comece pelo seu horário")).toBeVisible();
  await expect(page.getByText("Envie o print e o app cria as disciplinas e as aulas.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Criar disciplina à mão" })).toHaveAttribute("href", /\/courses\/new$/);
  await expectToFit(page);

  await button(page, "Enviar print do horário").click();
  const dialog = page.getByRole("dialog", { name: "Enviar print do horário" });
  await expect(dialog.getByRole("radio", { name: "Ler horário" })).toBeChecked();
  await dialog.locator("input[type=file]").setInputFiles(pdf("horario.pdf"));
  await button(dialog, "Enviar e ler horário").click();
  await acceptPrivacy(page);

  // Both courses are new here: the demo names one, the term had none.
  const read = page.getByRole("list", { name: "Horários lidos" });
  await read.getByLabel("Incluir Cálculo I, item 3").uncheck();
  await read.getByLabel("Incluir Física Experimental, item 5").uncheck();
  await button(page, "Confirmar 3 horários").click();
  await expect(page.getByRole("heading", { level: 1, name: "Calendário" })).toBeVisible();

  await page.goto(term);
  await expect(page.getByRole("link", { name: /Física Experimental/ }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Comece pelo seu horário")).toBeHidden();
});

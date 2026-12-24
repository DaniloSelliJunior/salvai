import { button, createCourse, createTerm, expect, expectToFit, pdf, tab, test } from "./app";

test.use({ settings: { AI_PROVIDER: "" } });

test("sem IA: o envio avisa antes, guarda o arquivo, e o cadastro à mão continua", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await button(page, "Enviar arquivo").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("A leitura por IA está desligada")).toBeVisible();
  await expect(dialog).toContainText("Falta configurar a chave. O README explica como. O arquivo será guardado mesmo assim.");
  await expect(dialog.getByRole("radio")).toHaveCount(0);
  await expectToFit(page);
  await dialog.locator("input[type=file]").setInputFiles(pdf("plano.pdf"));
  await button(dialog, "Só guardar o arquivo").click();
  await expect(dialog).toBeHidden();
  const files = page.getByRole("group", { name: "Arquivos" });
  await expect(files.getByRole("link", { name: /plano\.pdf/ })).toBeVisible();
  await expect(files).not.toContainText("Falhou"); // no reading was asked

  await expect(button(page, "Adicionar horário").first()).toBeVisible();
  await tab(page, "Notas").click();
  await expect(button(page, "Adicionar avaliação").first()).toBeVisible();
});

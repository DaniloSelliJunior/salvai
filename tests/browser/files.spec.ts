import { button, createCourse, createTerm, expect, expectToFit, pdf, test, upload } from "./app";

test("um arquivo: enviar, abrir, repetir, renomear, mover e apagar", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await upload(page, pdf("lista1.pdf"), "Só guardar");
  const files = page.getByRole("group", { name: "Arquivos" });
  const link = files.getByRole("link", { name: /^lista1\.pdf/ });
  await expect(link).toBeVisible();

  const sent = await page.request.get((await link.getAttribute("href"))!);
  expect(sent.headers()["content-type"]).toBe("application/pdf");
  expect(await sent.body()).toEqual(pdf("lista1.pdf").buffer);

  // The same contents again: the server asks first.
  await upload(page, { ...pdf("lista1.pdf"), name: "copia.pdf" }, "Só guardar");
  const repeated = page.getByRole("alertdialog", { name: "Este arquivo já foi enviado" });
  await expect(repeated).toContainText("lista1.pdf");
  await button(repeated, "Não enviar").click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(files.getByRole("link", { name: /pdf/ })).toHaveCount(1);

  await button(page, "Mais opções de lista1.pdf").click();
  await page.getByRole("menuitem", { name: "Renomear" }).click();
  await page.getByLabel("Novo nome").fill("Lista de derivadas.pdf");
  await button(page.getByRole("dialog"), "Salvar").click();
  const menu = button(page, "Mais opções de Lista de derivadas.pdf");
  await expect(menu).toBeFocused();
  await expectToFit(page);

  // To the term, where it is deleted.
  await menu.click();
  await page.getByRole("menuitem", { name: "Mover para outra disciplina" }).click();
  await button(page.getByRole("dialog"), "Mover arquivo").click();
  await expect(menu).toBeHidden();
  await page.goto(page.url().split("/courses/")[0]);
  await menu.click();
  await page.getByRole("menuitem", { name: "Apagar arquivo" }).click();
  const question = page.getByRole("alertdialog", { name: 'Apagar "Lista de derivadas.pdf"?' });
  await expect(question).toContainText("não dá para desfazer");
  await button(question, "Apagar arquivo").click();
  await expect(menu).toBeHidden();
  expect((await page.request.get(sent.url())).status()).toBe(404);
});

test("pelo teclado: pular o menu e confirmar a perda antes de apagar a disciplina", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await page.reload();
  const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
  await expect(skip).not.toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const edit = button(page, "Editar disciplina");
  await edit.focus();
  await page.keyboard.press("Enter");
  await button(page.getByRole("dialog"), "Apagar disciplina").press("Enter");
  const question = page.getByRole("alertdialog", { name: 'Apagar "Cálculo I"?' });
  await expect(question).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(edit).toBeFocused();
  await edit.press("Enter");
  await button(page.getByRole("dialog"), "Apagar disciplina").press("Enter");
  await button(question, "Apagar disciplina").press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Semestre 2026/2" })).toBeVisible();
  await expect(page.getByText("Nenhuma disciplina neste semestre ainda")).toBeVisible();
});

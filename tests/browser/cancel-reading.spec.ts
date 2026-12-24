import { acceptPrivacy, button, createCourse, createTerm, expect, expectToFit, pdf, test, upload } from "./app";

// The demo AI takes so long here that no reading ends by itself: only
// cancelling one lets the next in the queue start.
test.use({ settings: { AI_FAKE_DELAY_MS: "600000" } });

test("cancelar leitura: na tela de espera e na lista, durante a chamada e na fila", async ({ page, app }) => {
  await createTerm(page);
  await createCourse(page);
  const course = page.url();
  await upload(page, pdf("primeiro.pdf"), "Ler plano");
  await acceptPrivacy(page);
  await expect(page.getByRole("heading", { name: "Lendo o arquivo…" })).toBeVisible();
  await expect(page.getByText("Pode levar um pouco mais de 1 minuto.")).toBeVisible();
  await expectToFit(page);

  // Two more wait behind it.
  for (const name of ["segundo.pdf", "terceiro.pdf"]) {
    await page.goto(course);
    await upload(page, pdf(name), "Ler plano");
    await expect(page.getByRole("heading", { name: "Lendo o arquivo…" })).toBeVisible();
  }
  await page.goto(course);
  const files = page.getByRole("group", { name: "Arquivos" });
  const row = (name: string) => files.getByRole("listitem").filter({ hasText: name });
  await expect(row("primeiro.pdf")).toContainText("Lendo");
  await expect(row("segundo.pdf")).toContainText("Na fila");
  await expect(row("terceiro.pdf")).toContainText("Na fila");
  await expectToFit(page);

  // In the queue: one click, and the file can be read again.
  await button(files, /^Cancelar leitura ?: segundo.pdf$/).click();
  await expect(button(files, "Ler plano de segundo.pdf")).toBeVisible();
  await expect(files).toBeFocused();

  // During the call: the next one starts without waiting for it.
  await button(files, /^Cancelar leitura ?: primeiro.pdf$/).click();
  await expect(button(files, "Ler plano de primeiro.pdf")).toBeVisible();
  await expect(row("terceiro.pdf")).toContainText("Lendo");
  await expect.poll(() => app.log()).toContain("cancelada; nada foi gravado");

  // From the reading screen, back to where the file is.
  await button(files, "Ler plano de segundo.pdf").click();
  await expect(page.getByRole("heading", { name: "Lendo o arquivo…" })).toBeVisible();
  await button(page, "Cancelar leitura").click();
  await expect(page).toHaveURL(course);
  await expect(button(files, "Ler plano de segundo.pdf")).toBeVisible();
});

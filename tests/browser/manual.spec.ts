import { WEEKDAYS, button, choose, createCourse, createTerm, day, expect, expectToFit, tab, test } from "./app";

// Without the AI: everything has a manual entry (AGENTS.md, principle 4).

test("um semestre montado à mão: horário, feriado e calendário", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);

  await button(page, "Adicionar horário").click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog, "Dia da semana", WEEKDAYS[day(0).weekday - 1]);
  await dialog.getByLabel("Início", { exact: true }).fill("08:00");
  await dialog.getByLabel("Fim", { exact: true }).fill("10:00");
  await dialog.getByLabel("Local (opcional)").fill("Sala 12");
  await button(dialog, "Salvar horário").click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("list", { name: "Horários da disciplina" })).toContainText("08:00–10:00");

  // A slot that crosses it is refused, with the reason, and what was typed stays.
  await button(page, "Adicionar horário").click();
  await choose(page, dialog, "Dia da semana", WEEKDAYS[day(0).weekday - 1]);
  await dialog.getByLabel("Início", { exact: true }).fill("09:00");
  await dialog.getByLabel("Fim", { exact: true }).fill("11:00");
  await button(dialog, "Salvar horário").click();
  await expect(dialog.getByRole("alert")).toContainText("08:00–10:00");
  await expect(dialog.getByLabel("Início", { exact: true })).toHaveValue("09:00");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // The calendar has the lesson, until today becomes a holiday.
  const termUrl = page.url().split("/courses/")[0];
  await page.goto(`${termUrl}/calendar`);
  const week = page.getByRole("region", { name: "Calendário do semestre" });
  await expect(week.getByText("Sala 12").filter({ visible: true })).toBeVisible();
  await button(page, "Adicionar feriado").click();
  await dialog.getByLabel("Nome", { exact: true }).fill("Recesso");
  await dialog.getByLabel("Data", { exact: true }).fill(day(0).br);
  await button(dialog, "Salvar feriado").click();
  await expect(dialog).toBeHidden();
  await expect(button(page, `Editar Recesso, ${day(0).short}`)).toBeVisible();
  await expect(week.getByText("Sala 12").filter({ visible: true })).toBeHidden();
  await expectToFit(page);

  await page.getByRole("link", { name: "Mês", exact: true }).click();
  await expect(page).toHaveURL(/view=month/);
  await page.reload();
  await expect(week.getByText("Recesso").filter({ visible: true }).first()).toBeVisible();
  await expectToFit(page);
});

test("notas e presença: média, simulação que não salva e marca que continua depois de recarregar", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await button(page, "Adicionar horário").click();
  const dialog = page.getByRole("dialog");
  await choose(page, dialog, "Dia da semana", WEEKDAYS[day(0).weekday - 1]);
  await dialog.getByLabel("Início", { exact: true }).fill("08:00");
  await dialog.getByLabel("Fim", { exact: true }).fill("12:00");
  await button(dialog, "Salvar horário").click();
  await expect(dialog).toBeHidden();

  await tab(page, "Notas").click();
  for (const name of ["P1", "P2"]) {
    await button(page, "Adicionar avaliação").click();
    await dialog.getByLabel("Nome", { exact: true }).fill(name);
    await dialog.getByLabel("Peso em % (opcional)").fill("50");
    await button(dialog, "Salvar avaliação").click();
    await expect(dialog).toBeHidden();
  }
  const average = page.getByRole("region", { name: "Média" });
  await page.getByLabel(/^Nota de P1/).fill("8");
  await page.getByLabel(/^Nota de P1/).press("Enter");
  await expect(average).toContainText("8,0");

  await button(page, "Simular nota").click();
  await page.getByLabel("Nota simulada de P2").fill("7");
  const result = page.getByRole("region", { name: "Resultado da simulação" });
  await expect(result).toContainText("7,5");
  await expect(result).toContainText("Você passaria");
  await button(page, "Sair da simulação").click();
  await expect(average).toContainText("8,0");
  await page.reload();
  await expect(page.getByLabel(/^Nota de P1/)).toHaveValue("8");
  await expect(page.getByLabel(/^Nota de P2/)).toHaveValue("");
  await expectToFit(page);

  // Removing says what goes with it.
  await button(page, "Remover P1").click();
  const question = page.getByRole("alertdialog", { name: "Remover avaliação?" });
  await expect(question).toContainText("A nota 8,0 também será apagada.");
  await button(question, "Manter").click();

  await tab(page, "Presença").click();
  await page.getByLabel("Carga horária (horas)").fill("60");
  await page.getByLabel("Presença mínima (%)").fill("75");
  await button(page, "Salvar").click();
  const absent = page.getByRole("button", { name: `Faltei, ${day(0).short}` });
  await absent.click();
  await expect(page.getByText("Você faltou 4 h de 15 h permitidas.")).toBeVisible();
  await page.reload();
  await expect(absent).toHaveAttribute("aria-pressed", "true");

  // The earlier ones all at once; today's absence stays.
  await expect(page.getByText(/^\d aulas sem marca$/)).toBeVisible();
  await expectToFit(page);
  await button(page, /^Marcar as \d como Fui$/).click();
  await expect(page.getByRole("status").filter({ hasText: /aulas marcadas como Fui/ })).toBeFocused();
  await expect(absent).toHaveAttribute("aria-pressed", "true");
  const earlier = page.getByRole("list", { name: "Aulas até hoje" }).getByRole("button", { name: `Fui, ${day(-7).short}` });
  await expect(earlier).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: `Não teve aula, ${day(-7).short}` }).click();
  await page.reload();
  await expect(earlier).toHaveAttribute("aria-pressed", "false");
  await expectToFit(page);
});

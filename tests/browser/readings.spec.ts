import { acceptPrivacy, button, choose, createCourse, createTerm, day, expect, expectToFit, pdf, tab, test, upload } from "./app";

// The AI readings, with the demo provider (src/ai/demo-provider.ts): the same
// queue, checks and screens, without the network.

test("plano de ensino: ler, corrigir, confirmar e montar a regra com a proposta da IA", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await upload(page, pdf("plano.pdf"), "Ler plano");
  await acceptPrivacy(page);

  // The waiting screen becomes the review by itself.
  await expect(page.getByRole("heading", { level: 1, name: "Revisar leitura" })).toBeVisible();
  const read = page.getByRole("list", { name: "Avaliações lidas" });
  await expect(read.getByRole("listitem", { name: "P1", exact: true })).toContainText(day(14).br);
  await expect(page.getByLabel("Carga horária (horas)")).toHaveValue("60");
  await expect(page.getByLabel("Professor(a)")).toHaveValue("Profa. Demonstração");
  // The plan gives the absences (25%): the app does the sum.
  await expect(page.getByLabel("Presença mínima (%)")).toHaveValue("75");
  await expect(page.getByText("Conta do app: 100% − 25% de faltas.")).toBeVisible();
  const confirm = button(page, /^Confirmar \d/);
  await expect(confirm).toHaveAttribute("aria-disabled", "true");
  await expectToFit(page);

  // Without the rule of the plan (the next test keeps it), each assessment
  // weighs by itself.
  const useRule = page.getByRole("checkbox", { name: "Usar esta regra" });
  await expect(useRule).toBeChecked();
  await useRule.uncheck();

  // No date and no weight: may be saved like that.
  await button(read, "Corrigir Trabalho em grupo").click();
  await read.getByLabel("Peso (%)").fill("40");
  await button(read, "Salvar correção").click();
  await expect(confirm).toHaveAttribute("aria-disabled", "true");

  // Leaving now asks; two quick Backs do not get around it.
  const here = page.url();
  await page.evaluate(() => {
    history.back();
    history.back();
  });
  const leaving = page.getByRole("alertdialog", { name: "Sair sem salvar?" });
  await expect(leaving).toBeVisible();
  await expect(page).toHaveURL(here);
  await button(leaving, "Continuar aqui").click();
  await expect(leaving).toBeHidden();

  // The date outside the term blocks until it is resolved.
  await button(read, "Corrigir Prova substitutiva").click();
  await button(read, "Descartar item").click();
  await expect(confirm).not.toHaveAttribute("aria-disabled", "true");
  await confirm.click();
  await expect(page.getByRole("status").filter({ hasText: "3 avaliações adicionadas." })).toBeVisible();

  await expect(page.getByText("Profa. Demonstração")).toBeVisible();

  await tab(page, "Notas").click();
  await expect(page.getByLabel(/^Nota de Trabalho em grupo/)).toBeVisible();
  await page.getByRole("link", { name: "Editar regra" }).click();
  await button(page, "Propor regra com IA").click();
  await expect(page.getByText("Proposta da IA. Nada foi salvo.")).toBeVisible();
  await expectToFit(page);
  // "Trabalho" is not the name of any assessment: the student is told.
  await button(page, "Salvar regra").click();
  const question = page.getByRole("alertdialog", { name: /por conferir\?$/ });
  await expect(question).toContainText("Trabalho em grupo");
  await button(question, "Voltar e conferir").click();
  await expect(question).toBeHidden();
  const component = page.getByRole("listitem", { name: "Componente Trabalho" });
  await button(component, "Ligar avaliação").click();
  await page.getByRole("menuitem", { name: /^Trabalho em grupo/ }).click();
  await button(page, "Salvar regra").click();
  await expect(question).not.toContainText("vai ficar fora da média");
  await button(question, "Salvar mesmo assim").click(); // the scale is still to check
  await expect(page.getByText("Regra salva")).toBeVisible();
  await expectToFit(page);
});

test("plano de ensino: ajustar a regra na revisão e confirmar tudo junto", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await upload(page, pdf("plano.pdf"), "Ler plano");
  await acceptPrivacy(page);

  const read = page.getByRole("list", { name: "Avaliações lidas" });
  await button(read, "Corrigir Trabalho em grupo").click();
  await button(read, "Está certo assim").click(); // no date; the weight comes from the rule
  await button(read, "Corrigir Prova substitutiva").click();
  await read.getByLabel("Data", { exact: true }).fill("");
  await button(read, "Salvar correção").click();

  const rule = page.getByRole("region", { name: "Como a média é calculada" });
  await expect(rule).toContainText("Confira isto");
  await expectToFit(page);
  await button(rule, "Ajustar a regra").click();
  await expect(page.getByRole("heading", { name: "Ajustar a regra" })).toBeFocused();
  await expectToFit(page);
  await page.getByLabel("Média para aprovar").fill("7");
  await button(page, "Usar esta regra").click();
  await expect(rule).toContainText("aprovação com média 7");
  await expect(button(rule, "Ajustar a regra")).toBeFocused();
  await expect(read.getByRole("listitem", { name: "Prova substitutiva", exact: true })).toContainText("sem data"); // the correction stayed

  await button(page, "Confirmar 4 itens e a regra").click();
  await expect(page.getByRole("status").filter({ hasText: "4 avaliações adicionadas. Regra de média salva." })).toBeVisible();
  await tab(page, "Notas").click();
  await expect(page.getByText("Regra salva")).toBeVisible();
  await page.getByLabel(/^Nota de P1/).fill("8");
  await page.getByLabel(/^Nota de P1/).press("Enter");
  await expect(page.getByText("Já vale 2,4 pontos de 10", { exact: false })).toBeVisible();
  await expectToFit(page);
});

test("horário: resolver conflito, dia que falta e disciplina nova, e ver no calendário", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await page.goto(page.url().split("/courses/")[0]);
  await upload(page, pdf("horario.pdf"), "Ler horário");
  await acceptPrivacy(page);

  const read = page.getByRole("list", { name: "Horários lidos" });
  await expect(read).toBeVisible();
  await expect(page.getByRole("region", { name: "Disciplinas que o semestre ainda não tem" })).toContainText("Física Experimental");
  await read.getByLabel("Incluir Cálculo I, item 3").uncheck();
  await button(read, "Corrigir Física Experimental, item 5").click();
  await choose(page, read, "Dia", "Quinta");
  await button(read, "Salvar correção").click();
  await expectToFit(page);
  await button(page, "Confirmar 4 horários").click();

  await expect(page.getByRole("status").filter({ hasText: "4 horários salvos da leitura." })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Calendário" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Calendário do semestre" })).toContainText("Lab 3");
  await expectToFit(page);
});

test("um arquivo já guardado: sem o aceite nada é enviado; descartar não grava nada", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await upload(page, pdf("plano.pdf"), "Só guardar");
  const read = button(page, "Ler plano de plano.pdf");
  await read.click();
  const notice = page.getByRole("alertdialog", { name: "Antes da primeira leitura por IA" });
  await button(notice, "Não enviar").click();
  await expect(notice).toBeHidden();
  await expect(read).toBeFocused();
  await read.click();
  await acceptPrivacy(page);

  await button(page, "Descartar leitura").click();
  await button(page.getByRole("alertdialog"), "Descartar leitura").click();
  await expect(page.getByRole("heading", { level: 1, name: "Cálculo I" })).toBeVisible();
  await expect(read).toBeVisible(); // the file stayed, and can be read again
  await tab(page, "Notas").click();
  await expect(page.getByText("Nenhuma avaliação cadastrada")).toBeVisible();
});

test("plano de ensino: professor diferente do cadastrado só muda com a escolha", async ({ page }) => {
  await createTerm(page);
  await createCourse(page);
  await button(page, "Editar disciplina").click();
  await page.getByLabel(/^Professor/).fill("Bia Teste");
  await button(page, "Salvar").click();
  await expect(page.getByText("Bia Teste")).toBeVisible();
  await upload(page, pdf("plano.pdf"), "Ler plano");
  await acceptPrivacy(page);

  const choice = page.getByRole("group", { name: "Qual vale em Professor(a)" });
  await expect(choice).toBeVisible();
  await expect(page.getByText("Escolha o que vale em Professor(a).")).toBeVisible();
  await expectToFit(page);
  await button(choice, "Manter Bia Teste").click();
  await expect(page.getByText("Escolha o que vale em Professor(a).")).toBeHidden();
  const read = page.getByRole("list", { name: "Avaliações lidas" });
  for (const name of ["Trabalho em grupo", "Prova substitutiva"]) {
    await button(read, `Corrigir ${name}`).click();
    await button(read, "Descartar item").click();
  }
  await button(page, /^Confirmar \d/).click();
  await expect(page.getByRole("status").filter({ hasText: "2 avaliações adicionadas." })).toBeVisible();
  await expect(page.getByText("Bia Teste")).toBeVisible();
  await tab(page, "Presença").click();
  await expect(page.getByText(/15 h permitidas/)).toBeVisible(); // 60 h, 75%
});

import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { type Locator, type Page, expect, test as base } from "@playwright/test";
import { textPdf } from "../../src/ai/synthetic-files";

// Each test gets its own app: a new temporary folder, the real migrations and
// the built server on a free port. What is set here wins over .env and
// .env.local, so the tests never see the author's data, key or provider.

async function freePort(): Promise<number> {
  const server = net.createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as net.AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

type Server = { url: string; folder: string; log: () => string; stop: () => Promise<void> };

async function startApp(settings: Record<string, string>): Promise<Server> {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "salvai-browser-"));
  const env = {
    ...process.env,
    DATA_DIR: folder,
    AI_PROVIDER: "fake",
    GEMINI_API_KEY: "",
    GEMINI_MODEL: "",
    MAX_UPLOAD_MB: "20",
    AI_FAKE_DELAY_MS: "",
    ...settings,
  };
  let log = "";
  let app: ChildProcess | undefined;
  async function stop() {
    if (app && app.exitCode === null && app.signalCode === null) {
      app.kill();
      await once(app, "exit");
    }
    fs.rmSync(folder, { recursive: true });
  }
  try {
    execFileSync("npm", ["run", "-s", "db:migrate"], { env, stdio: "pipe" });
    const port = await freePort();
    const url = `http://127.0.0.1:${port}`;
    app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], { env });
    for (const output of [app.stdout, app.stderr]) output?.on("data", (text) => (log += text));
    // The first page starts the AI processor too, and its first line says
    // which provider it has: nothing goes on with a real one. Without a
    // provider (settings with AI_PROVIDER empty) it names none.
    await expect(async () => {
      if (app?.exitCode !== null) throw new Error(`O app não subiu. Rode "npm run build" antes.\n${log}`);
      expect((await fetch(`${url}/terms/new`)).status).toBe(200);
      expect(log).toContain("Processador de IA iniciado");
      expect(log.includes("provedor de demonstração")).toBe(env.AI_PROVIDER === "fake");
      expect(log).not.toContain("Gemini");
    }).toPass({ timeout: 20_000 });
    return { url, folder, log: () => log, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}

// `settings`: variables of one test (test.use({ settings: {...} })).
export const test = base.extend<{ settings: Record<string, string>; app: Server }>({
  settings: [{}, { option: true }],
  app: async ({ settings }, provide) => {
    const app = await startApp(settings);
    await provide(app);
    await app.stop();
  },
  baseURL: async ({ app }, provide) => provide(app.url),
  // Any error of the page fails the test, even one nobody was looking for.
  page: async ({ page }, provide) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // Chrome also logs the 409 with which the server asks before sending.
    const asked = "Failed to load resource: the server responded with a status of 409 (Conflict)";
    page.on("console", (message) => message.type() === "error" && message.text() !== asked && errors.push(message.text()));
    await provide(page);
    expect(errors).toEqual([]);
  },
});
export { expect };

// Days from today: the demo AI answers with dates around today, and lessons
// can only be marked until today.
export function day(offset: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  const two = (value: number) => String(value).padStart(2, "0");
  const [dd, mm, yyyy] = [two(date.getDate()), two(date.getMonth() + 1), String(date.getFullYear())];
  return { br: `${dd}/${mm}/${yyyy}`, short: `${dd}/${mm}`, iso: `${yyyy}-${mm}-${dd}`, weekday: date.getDay() || 7 };
}

export const WEEKDAYS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

export const button = (scope: Page | Locator, name: string | RegExp) =>
  scope.getByRole("button", { name, exact: typeof name === "string" });

export async function choose(page: Page, scope: Page | Locator, label: string, option: string) {
  await scope.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

// A term that contains today, and one course in it.
export async function createTerm(page: Page, name = "2026/2") {
  await page.goto("/terms/new");
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await page.getByLabel("Início", { exact: true }).fill(day(-60).br);
  await page.getByLabel("Fim", { exact: true }).fill(day(70).br);
  await button(page, "Criar semestre").click();
  await expect(page.getByRole("heading", { level: 1, name: `Semestre ${name}` })).toBeVisible();
}

export async function createCourse(page: Page, name = "Cálculo I") {
  await page.goto(`${new URL(page.url()).pathname.split("/").slice(0, 3).join("/")}/courses/new`);
  await page.getByLabel("Nome", { exact: true }).fill(name);
  await button(page, "Criar disciplina").click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
}

export const tab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Abas da disciplina" }).getByRole("link", { name, exact: true });

export const pdf = (name: string, text = name) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(textPdf([[text]])),
});

export async function upload(page: Page, file: ReturnType<typeof pdf>, choice: "Só guardar" | "Ler horário" | "Ler plano") {
  await button(page, "Enviar arquivo").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=file]").setInputFiles(file);
  await dialog.getByText(choice, { exact: true }).click();
  await button(dialog, /^Enviar/).click();
}

export async function acceptPrivacy(page: Page) {
  const notice = page.getByRole("alertdialog", { name: "Antes da primeira leitura por IA" });
  await expect(notice).toContainText("O arquivo vai para o Google");
  await button(notice, "Enviar para leitura").click();
}

// Nothing makes the page scroll sideways, at the width of the project.
export async function expectToFit(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
}

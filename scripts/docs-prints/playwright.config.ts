import { defineConfig } from "@playwright/test";

// npm run docs:prints: the images of the README (docs/img). Not a test: it is
// apart from playwright.config.ts, so npm run test:browser never writes them.
export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results",
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: { channel: "chrome", locale: "pt-BR", timezoneId: "America/Sao_Paulo" },
});

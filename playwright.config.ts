import { defineConfig } from "@playwright/test";

// The browser tests (npm run test:browser): the built app, with the demo AI
// and an invented database in a new temporary folder for each test
// (tests/browser/app.ts). Uses the Chrome already installed: nothing to
// download.
export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  workers: 3,
  // A test that fails once has a cause to find: never tried again on its own.
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    channel: "chrome",
    locale: "pt-BR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "computador", use: { viewport: { width: 1280, height: 900 } } },
    { name: "celular", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
});

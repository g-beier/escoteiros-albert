import { defineConfig, devices } from "@playwright/test";

/** Capturas dos guias da Ajuda: chamadas só por `run.mjs`, fora da suíte e2e e da CI. */
const PORT = 3220;

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.capture.ts",
  outputDir: "../test-results/help-images",
  workers: 1,
  timeout: 40_000,
  expect: { timeout: 10_000 },
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  },
  webServer: {
    command: `npx next dev --port ${PORT}`,
    cwd: "..",
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 60_000,
    stdout: "ignore",
    stderr: "pipe",
    env: {
      E2E_LOGIN: "1",
      APP_URL: `http://localhost:${PORT}`,
      NODE_OPTIONS: `--require ${require.resolve("./clock.cjs")}`,
    },
  },
});

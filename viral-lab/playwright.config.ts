import { defineConfig, devices } from "@playwright/test";
import { BASE_URL } from "./tests/e2e/env";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  reporter: [["list"]],
  use: { baseURL: BASE_URL, locale: "es-AR", timezoneId: "America/Argentina/Buenos_Aires", screenshot: "only-on-failure", actionTimeout: 10_000, navigationTimeout: 20_000 },
  projects: [
    { name: "preparar", testMatch: /.*\.setup\.ts/ },
    { name: "chromium", use: devices["Desktop Chrome"], dependencies: ["preparar"] },
  ],
  webServer: { command: "node --import tsx tests/e2e/server.ts", url: `${BASE_URL}/api/health`, timeout: 90_000, reuseExistingServer: !process.env.CI, stdout: "ignore", stderr: "pipe", gracefulShutdown: { signal: "SIGTERM", timeout: 5000 } },
});

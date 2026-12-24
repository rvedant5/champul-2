import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL ?? "https://champul2.champul.workers.dev";
const reportDir = process.env.E2E_REPORT_DIR ?? "playwright-report";
const outputDir = process.env.E2E_OUTPUT_DIR ?? "test-results";

export default defineConfig({
  testDir: "e2e",
  outputDir,
  timeout: 60000,
  retries: 1,
  reporter: [["list"], ["html", { outputFolder: reportDir, open: "never" }]],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      testIgnore: /slow\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
    },
    {
      name: "phone",
      testIgnore: [/slow\.spec\.ts/, /multiplayer\.spec\.ts/],
      use: { ...devices["Pixel 5"] },
    },
    {
      name: "slow",
      testMatch: /slow\.spec\.ts/,
      timeout: 240000,
      retries: 0,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } },
    },
  ],
});

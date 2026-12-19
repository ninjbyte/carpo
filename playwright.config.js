import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  timeout: 300_000,
  workers: 1,
  use: {
    baseURL: process.env.SITE_URL || "http://127.0.0.1:4173/",
    channel: process.env.CHANNEL || "chrome",
    headless: true,
    locale: "it-IT",
    timezoneId: "Europe/Rome",
    viewport: { width: 1366, height: 850 },
  },
  webServer: process.env.SITE_URL
    ? undefined
    : {
        command: "npm run preview -- --port 4173",
        port: 4173,
        reuseExistingServer: true,
      },
});

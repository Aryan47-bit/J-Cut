import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.e2e.ts",
  timeout: 120000,
  workers: 1,
  use: { channel: "chrome", baseURL: "http://127.0.0.1:5173", headless: true },
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js apps/web --host 127.0.0.1 --strictPort",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: false,
  },
});

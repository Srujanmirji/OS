import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: './tests',
  // Avoid competing software WebGL renderers on the shared Linux runner.
  workers: process.env.CI ? 1 : undefined,
  // Room visits on the runner's software renderer can take over a minute.
  timeout: process.env.CI ? 180000 : 30000,
  expect: { timeout: process.env.CI ? 15000 : 5000 },
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: process.env.CI ? 640 : 1280, height: 720 },
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    url: baseURL,
  },
});

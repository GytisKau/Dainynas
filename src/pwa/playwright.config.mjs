import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.mjs',
  workers: 1,
  use: {
    baseURL: 'http://localhost:4174',
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'pnpm run preview',
    url: 'http://localhost:4174',
    reuseExistingServer: !process.env.CI,
  },
})

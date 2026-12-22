import { defineConfig } from '@playwright/test'

const accounts = process.env.DAINYNAS_ACCOUNT_TESTS === '1'
const port = accounts ? 4176 : 4175
const url = 'http://localhost:' + port

export default defineConfig({
  testDir: './tests',
  testMatch: accounts ? '**/accounts.spec.mjs' : '**/*.spec.mjs',
  testIgnore: accounts ? [] : ['**/accounts.spec.mjs'],
  outputDir: accounts ? 'test-results/accounts' : 'test-results/catalog',
  workers: 1,
  use: {
    baseURL: url,
    channel: process.env.BROWSER_CHANNEL || 'chrome',
    viewport: { width: 1366, height: 900 },
  },
  webServer: {
    command: 'pnpm exec vite preview --port ' + port + ' --strictPort --bypass-lock',
    url,
  },
})

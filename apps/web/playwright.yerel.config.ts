import { defineConfig, devices } from '@playwright/test'

// DENEME ORTAMI (deneme-ortami.yml): boş yerel Supabase, uydurma veri.
// `.env.local` BİLEREK okunmaz: canlı adres buraya girmemeli.
const PORT = 3100
export default defineConfig({
  testDir: './e2e-yerel',
  globalSetup: './e2e-yerel/kur.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: `npm run start -- -p ${PORT}`, url: `http://localhost:${PORT}`, reuseExistingServer: false, timeout: 60_000 },
})

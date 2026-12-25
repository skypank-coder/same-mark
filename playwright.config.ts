import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  timeout: 45_000,
  // Uses the Chrome already on this computer. CI installs its own Chromium.
  use: { baseURL: 'http://localhost:4188', channel: process.env.CI ? undefined : 'chrome' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: { command: 'npm run preview -- --port 4188 --strictPort', port: 4188, reuseExistingServer: !process.env.CI },
})

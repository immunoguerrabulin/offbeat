import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run against the production build served by `vite preview`.
export default defineConfig({
  testDir: './e2e',
  // Reviewer and scratch harnesses live under e2e/review/ with their own configs.
  testIgnore: ['**/review/**'],
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  webServer: {
    // --bypass-lock: Vite 8 otherwise refuses to start when another preview of this project is running.
    command: 'npm run build && npx vite preview --port 4173 --strictPort --bypass-lock',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 180_000,
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
})

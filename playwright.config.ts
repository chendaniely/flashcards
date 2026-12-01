// Browser tests run against the built site, served by `vite preview` at the Pages path. `make e2e`
// builds first, the same site CI deploys except that its Content Security Policy names this test
// server instead of the Pages address (CI checks the deployed one separately).
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:4173/flashcards/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});

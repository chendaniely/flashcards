// Browser tests run against the built site, served by `vite preview` at the Pages path. `make e2e`
// builds first, the same site CI deploys except that its Content Security Policy names this test
// server instead of the Pages address (CI checks the deployed one separately).
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://localhost:4173/flashcards/';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // CI retries a failed test once, to report it as flaky, and still fails the run: a flaky test is
  // a bug to fix, not one to pass on a retry (council reliability 9).
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  reporter: process.env.CI ? 'line' : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});

import { defineConfig, devices } from '@playwright/test'

/**
 * Read-only checks of the live site (`npm run test:live`). They only load pages and
 * files any visitor can, and never sign in or open an event page (that would create an
 * anonymous user): production data is never touched. CI runs them after each deploy.
 * LIVE_URL points them elsewhere, e.g. a hosting preview channel.
 */
export default defineConfig({
  testDir: './e2e-live',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.LIVE_URL || 'https://cookie-voting.web.app',
    launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined },
  },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
})

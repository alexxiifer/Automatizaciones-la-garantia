import { defineConfig, devices } from '@playwright/test';
import { config as loadEnv } from 'dotenv';
import path from 'path';

loadEnv({ path: path.resolve(__dirname, '.env'), quiet: true });

const isHeaded =
  process.argv.includes('--headed') ||
  process.argv.includes('--ui') ||
  process.env.HEADED === 'true';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 120000,
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['list'],
  ],
  use: {
    baseURL: 'https://dev-umssy.zer4c.dev',
    viewport: { width: 1280, height: 720 },
    screenshot: 'on',
    video: { mode: 'on', size: { width: 1280, height: 720 } },
    trace: 'off',
    actionTimeout: 25000,
    navigationTimeout: 40000,
    launchOptions: {
      slowMo: isHeaded ? 120 : 0,
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});

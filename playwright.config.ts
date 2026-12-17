import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5183'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 2,
  use: {
    baseURL,
    reducedMotion: 'reduce',
    video: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'firefox',
      use: {
        browserName: 'firefox',
        launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } },
        viewport: { width: 390, height: 844 },
      },
    },
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        launchOptions: { args: ['--mute-audio'] },
        viewport: { width: 1366, height: 850 },
      },
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit', viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: 'npm run dev -- --mode test --host 127.0.0.1 --port 5183 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})

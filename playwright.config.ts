import { defineConfig } from '@playwright/test'

/** Chrome with simulated camera/microphone (no real devices needed). Set CHROME_PATH or use the installed "chrome" channel. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1600, height: 1000 },
    permissions: ['camera', 'microphone'],
    launchOptions: {
      executablePath: process.env.CHROME_PATH || undefined,
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
    },
    channel: process.env.CHROME_PATH ? undefined : 'chrome',
  },
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true, timeout: 60_000 },
})

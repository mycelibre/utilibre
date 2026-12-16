import { defineConfig, devices } from '@playwright/test';

const externalBaseUrl = process.env.E2E_BASE_URL;
const localPort = process.env.E2E_PORT || '4174';
const localBaseUrl = `http://127.0.0.1:${localPort}`;
const ssrPort = String(Number(localPort) + 1);
const ssrUrl = `http://127.0.0.1:${ssrPort}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: externalBaseUrl || localBaseUrl,
    trace: 'retain-on-failure',
  },
  webServer: externalBaseUrl ? undefined : [{
    command: `npm run dev -- --port ${localPort}`,
    url: `${localBaseUrl}/en/`,
    reuseExistingServer: !process.env.CI,
  }, {
    // Vite's fallback has no navigation without JS. Exercise the actual HTML server.
    command: 'npm run build && node server/server.mjs',
    env: { PORT: ssrPort, LISTEN_ADDRESS: '127.0.0.1' },
    url: `${ssrUrl}/healthz`,
    reuseExistingServer: false,
  }],
  metadata: { ssrUrl: externalBaseUrl || ssrUrl },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  ],
});

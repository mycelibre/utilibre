import { defineConfig, devices } from '@playwright/test';

if (process.env.E2E_BASE_URL) throw Error('Browser fixtures require isolated loopback servers');
const localPort = process.env.E2E_PORT || '4174';
if (!/^[0-9]{4,5}$/.test(localPort) || Number(localPort) < 1024 || Number(localPort) > 65534) throw Error('Invalid local port');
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
    baseURL: localBaseUrl,
    trace: 'off',
  },
  webServer: [{
    command: `npm run preview -- --strictPort --port ${localPort}`,
    url: `${localBaseUrl}/en/`,
    reuseExistingServer: false,
  }, {
    // Vite's fallback has no navigation without JS. Exercise the actual HTML server.
    command: 'node server/server.mjs',
    // The canonical origin affects metadata only. Both test servers stay on loopback.
    env: { PUBLIC_PORTAL_ORIGIN: 'https://utilibre.org', PRIVATE_PREVIEW: '0', STATUS_SERVICES: '', ENABLED_SERVICES: 'searxng,bentopdf', PUBLIC_PDF_URL: 'https://pdf.utility.test/', PRIVATE_BIND_IP: '', PORT: ssrPort, LISTEN_ADDRESS: '127.0.0.1' },
    url: `${ssrUrl}/healthz`,
    reuseExistingServer: false,
  }],
  metadata: { ssrUrl: ssrUrl },
  projects: process.env.CROSS_BROWSER === '1' ? [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ] : [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  ],
});

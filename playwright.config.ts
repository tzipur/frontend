import { defineConfig } from '@playwright/test';

/**
 * End-to-end tests (e2e/): the real app, built for production, in an
 * installed browser. Supabase, the backend and Turnstile are fakes
 * (e2e/fakes.ts), so nothing leaves the machine and no browser is downloaded.
 * Locally the browser is Edge; CI sets E2E_CHANNEL=chrome.
 */

const PORT = 4174;
// Its own folder, so a test run never replaces the dist/ you build yourself.
const OUT_DIR = 'node_modules/.e2e-dist';
const vite = 'node node_modules/vite/bin/vite.js';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  outputDir: 'test-results',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.E2E_CHANNEL ?? 'msedge',
    locale: 'he-IL',
    timezoneId: 'Asia/Jerusalem',
    // The service worker would answer some requests itself, out of the fakes' sight.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `${vite} build --outDir ${OUT_DIR} && ${vite} preview --outDir ${OUT_DIR} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Never a dev server that is already running: that one talks to the real Supabase.
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_OFFLINE_MODE: 'false',
      VITE_SUPABASE_URL: 'https://supabase.test',
      VITE_SUPABASE_ANON_KEY: 'e2e-anon-key',
      VITE_TURNSTILE_SITE_KEY: 'e2e-site-key',
      // The web build's admin pages (ADM-LCK1); e2e/admin.spec.ts tests them.
      VITE_ADMIN_ENABLED: 'true',
    },
  },
});

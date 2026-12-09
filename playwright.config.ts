import { defineConfig, devices } from '@playwright/test'
import { build, LIVE_URL, PORT, PROD_PORT, PRODUCTION_PREVIEW_ENV } from './tests/env.ts'

/**
 * Browser tests against the production build served like GitHub Pages (run `npm run build`
 * first). Projects:
 *   desktop / mobile      – the build of `npm run build` (demo or production, per site.config.ts)
 *   production-preview    – demo projects only: a production build made on the fly, to verify the
 *                           demo → production transition (indexing, canonical, sitemap, no demo
 *                           notice, no real service activated by the mode alone)
 * LIVE_URL=https://<owner>.github.io runs desktop/mobile against the deployed site.
 *
 * tests/starter = generic tests (keep), tests/site = customer-specific tests (write per project).
 */
const local = `http://127.0.0.1:${PORT}`
const withPreview = !LIVE_URL && build.mode === 'demo'
const processEnv = Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => typeof e[1] === 'string'))

export default defineConfig({
  testDir: 'tests',
  // Default per test. Tests that visit every page (responsive.spec.ts) scale their own limit with
  // the page count: src/config/e2e-timeouts.ts.
  timeout: 45_000,
  expect: { timeout: 7_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: LIVE_URL ?? local,
    trace: 'retain-on-failure',
  },
  webServer: LIVE_URL
    ? undefined
    : [
        {
          command: `node scripts/serve-dist.mjs --port ${PORT}`,
          url: `${local}${build.basePath}`,
          reuseExistingServer: false,
          timeout: 30_000,
        },
        ...(withPreview
          ? [
              {
                command: `node scripts/build.mjs && node scripts/serve-dist.mjs --port ${PROD_PORT}`,
                env: { ...processEnv, ...PRODUCTION_PREVIEW_ENV },
                url: `http://127.0.0.1:${PROD_PORT}/`,
                reuseExistingServer: false,
                timeout: 180_000,
              },
            ]
          : []),
      ],
  projects: [
    {
      name: 'desktop',
      testIgnore: /production-preview\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      testIgnore: /production-preview\.spec\.ts|responsive\.spec\.ts/,
      use: { ...devices['Pixel 7'] },
    },
    ...(withPreview
      ? [
          {
            name: 'production-preview',
            testMatch: /production-preview\.spec\.ts/,
            use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, baseURL: `http://127.0.0.1:${PROD_PORT}` },
          },
        ]
      : []),
  ],
})

import { defineConfig } from 'vitest/config'
import { defineConstants, resolveBuild } from './src/config/build.ts'

/**
 * Unit tests (fast, Node environment, no browser): configuration, routing, SEO, forms, analytics,
 * scripts and the Apps Script backend. Browser behaviour is covered by Playwright (tests/).
 * App modules see demo-mode constants; mode-dependent logic is written as pure functions that
 * take the mode as a parameter so both modes can be tested.
 *
 * Run through `npm test` (scripts/vitest.mjs): on Windows it fixes the lower-case drive letter
 * problem of VS Code terminals that otherwise breaks Vitest.
 */
export default defineConfig({
  define: defineConstants(resolveBuild({ SITE_MODE: 'demo' })),
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.{ts,mjs}', 'apps-script/**/*.test.ts'],
  },
})

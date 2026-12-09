/**
 * Shared settings of the Playwright suite (imported by playwright.config.ts and the tests).
 */
import { DEFAULT_PORT, resolveBuild } from '../src/config/build.ts'

/** The build produced by `npm run build` (mode from site.config.ts unless SITE_MODE is set). */
export const build = resolveBuild(process.env)

/** Run the suite against a deployed site instead: LIVE_URL=https://<owner>.github.io */
export const LIVE_URL = process.env.LIVE_URL

export const PORT = Number(process.env.E2E_PORT ?? DEFAULT_PORT)
export const PROD_PORT = PORT + 1

/**
 * Production preview: a production-mode build of the same project served at the domain root, used
 * to test the demo → production transition without any real service configured.
 */
export const PRODUCTION_PREVIEW_ENV = {
  SITE_MODE: 'production',
  SITE_URL: `http://127.0.0.1:${PROD_PORT}/`,
  BASE_PATH: '/',
  OUT_DIR: '.e2e/production',
  FORM_ENDPOINT: '',
  TURNSTILE_SITE_KEY: '',
  ANALYTICS_ID: '',
}
export const productionBuild = resolveBuild(PRODUCTION_PREVIEW_ENV)

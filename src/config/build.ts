/**
 * Build-time resolution of the deployment settings (mode, base path, absolute URL, CNAME and the
 * production-only integration values) from site.config.ts plus environment overrides.
 *
 * Used by vite.config.ts, playwright.config.ts and the Node scripts. Never imported by browser
 * code: the app receives the resolved values as compile-time constants (see defineConstants).
 * Node imports this file directly (type stripping), so local imports keep their .ts extension.
 */
import { site, type SiteMode } from '../../site.config.ts'

export type BuildEnv = Record<string, string | undefined>

export interface ResolvedBuild {
  mode: SiteMode
  /** Vite base path, always starting and ending with "/". */
  basePath: string
  /** Absolute URL the build is served from, ending with the base path. */
  siteUrl: string
  /** Output directory of the client build. */
  outDir: string
  /** Custom domain for GitHub Pages (CNAME file), production only. */
  cname: string | null
  /** Production-only public integration values. Always empty in demo builds. */
  formEndpoint: string
  /** Cloudflare Turnstile site key (public; the widget is created in invisible mode). */
  turnstileSiteKey: string
  analyticsId: string
}

/** Port of the local GitHub-Pages-like server (scripts/serve-dist.mjs, Playwright). */
export const DEFAULT_PORT = 4351

export function normalizeBase(value: string): string {
  const trimmed = value.trim().replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : '/'
}

function parseMode(value: string): SiteMode {
  if (value === 'demo' || value === 'production') return value
  throw new Error(`Invalid site mode "${value}". Use "demo" or "production".`)
}

function parseUrl(value: string, what: string): URL {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol')
    return url
  } catch {
    throw new Error(`${what} must be an absolute http(s) URL, got "${value}".`)
  }
}

export function resolveBuild(env: BuildEnv = process.env): ResolvedBuild {
  const mode = parseMode((env.SITE_MODE || site.mode).trim())
  const outDir = env.OUT_DIR?.trim() || 'dist'
  const clean = (v: string | undefined) => (v ?? '').trim()

  if (mode === 'production') {
    const raw = clean(env.SITE_URL) || site.deployment.productionUrl
    if (!raw) {
      throw new Error(
        'Production mode requires deployment.productionUrl in site.config.ts (the authorised production URL).',
      )
    }
    const url = parseUrl(raw, 'deployment.productionUrl / SITE_URL')
    const basePath = normalizeBase(env.BASE_PATH ?? url.pathname)
    return {
      mode,
      basePath,
      siteUrl: url.origin + basePath,
      outDir,
      cname: url.hostname.endsWith('.github.io') || url.hostname === 'localhost' || url.hostname === '127.0.0.1' ? null : url.hostname,
      formEndpoint: clean(env.FORM_ENDPOINT),
      turnstileSiteKey: clean(env.TURNSTILE_SITE_KEY),
      analyticsId: site.integrations.analytics.selected ? clean(env.ANALYTICS_ID) : '',
    }
  }

  // Demo: the base path follows the repository name unless overridden.
  let siteUrl: string
  let basePath: string
  if (clean(env.SITE_URL)) {
    const url = parseUrl(clean(env.SITE_URL), 'SITE_URL')
    basePath = normalizeBase(env.BASE_PATH ?? url.pathname)
    siteUrl = url.origin + basePath
  } else {
    basePath = normalizeBase(env.BASE_PATH ?? site.deployment.repository)
    const origin = site.deployment.githubOwner
      ? `https://${site.deployment.githubOwner.toLowerCase()}.github.io`
      : `http://127.0.0.1:${DEFAULT_PORT}`
    siteUrl = origin + basePath
  }
  // A demo never sends, stores or tracks anything: production integration values are dropped.
  return { mode, basePath, siteUrl, outDir, cname: null, formEndpoint: '', turnstileSiteKey: '', analyticsId: '' }
}

/** Compile-time constants for the app (declared in src/vite-env.d.ts). */
export function defineConstants(build: ResolvedBuild): Record<string, string> {
  return {
    __SITE_MODE__: JSON.stringify(build.mode),
    __SITE_URL__: JSON.stringify(build.siteUrl),
    __FORM_ENDPOINT__: JSON.stringify(build.formEndpoint),
    __TURNSTILE_SITE_KEY__: JSON.stringify(build.turnstileSiteKey),
    __ANALYTICS_ID__: JSON.stringify(build.analyticsId),
  }
}

/**
 * Home page paths of every locale ("/" and "/<locale>" for the other locales). The inline boot
 * script in index.html uses them to detect a fresh homepage load (signature intro).
 */
export function homePaths(): string[] {
  return ['/', ...site.locales.filter((l) => l !== site.defaultLocale).map((l) => `/${l}`)]
}

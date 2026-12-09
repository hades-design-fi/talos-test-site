/**
 * Runtime view of the configuration for browser and prerender code: the build mode and URL are
 * compile-time constants (vite.config.ts), so demo-only and production-only code paths are
 * removed from the bundle they do not belong to.
 *
 * Do NOT import this module from src/routes.ts or anything it imports: the route registry is
 * also loaded by Playwright and Node, where the build constants do not exist. Use ./urls there.
 */
import { site } from '../../site.config'
import { absoluteUrl as absoluteUrlFor, mailtoHref, telHref } from './urls'

export { site, mailtoHref, telHref }

export const SITE_MODE = __SITE_MODE__
export const isDemo = __SITE_MODE__ === 'demo'
export const isProduction = __SITE_MODE__ === 'production'

/** Absolute URL of the site root (ends with "/"). */
export const SITE_URL = __SITE_URL__

/** Base path of the deployment ("/" or "/<repository>/"). */
export const BASE_PATH = import.meta.env.BASE_URL

/** Resolve a file in public/ against the base path: asset('images/a.webp') → /repo/images/a.webp */
export function asset(path: string): string {
  return `${BASE_PATH}${path.replace(/^\/+/, '')}`
}

/** Absolute URL of a route path or public file (defaults to this build's site URL). */
export function absoluteUrl(path: string, siteUrl: string = SITE_URL): string {
  return absoluteUrlFor(path, siteUrl)
}

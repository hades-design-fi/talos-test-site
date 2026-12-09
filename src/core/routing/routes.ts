/**
 * Route registry types and pure helpers. The project's registry lives in src/routes.ts and is
 * the single source of truth for every URL: the router, prerendering, <head> metadata, sitemap,
 * hreflang alternates, the main navigation and the generic tests all read it.
 *
 * This module is pure data/logic (no React, no browser APIs) so Playwright and Node can import it.
 */
import type { LocaleCode, SiteConfig } from '../../../site.config'

export interface RouteSection {
  /** Element id of the section (URL fragment), e.g. "palvelut". */
  id: string
  label: string
  /** Show the section in the main navigation right after its page (single-page / Hermes). */
  nav?: boolean
}

export interface PreloadLink {
  as: 'image' | 'font'
  href?: string
  type?: string
  imagesrcset?: string
  imagesizes?: string
}

export interface JsonLdContext {
  /** Absolute URL of the page. */
  url: string
  /** Absolute URL of the site root (ends with "/"). */
  siteUrl: string
  route: RouteDef
}

export interface RouteDef {
  /** Stable unique id; also the key of the page component map (src/app/pages.ts). */
  id: string
  /** URL path without base path: "/", "/palvelut", "/en/services". Lowercase a–z, 0–9 and "-". */
  path: string
  /** Defaults to site.defaultLocale. Routes of other locales live under "/<locale>". */
  locale?: LocaleCode
  /** Routes sharing a key are language versions of each other (hreflang, language switcher). */
  translationKey?: string
  /** Page part of the <title>; the full title is site.seo.titleTemplate with %s replaced. */
  title: string
  /** Unique meta description (about 50–160 characters). */
  description: string
  /** Main navigation entry. The default-locale home must be first and labelled "Etusivu". */
  nav?: { label: string; order: number }
  /** In-page sections (anchor targets). Sections with nav: true appear in the main navigation. */
  sections?: readonly RouteSection[]
  /** false → always noindex and left out of the sitemap (e.g. thank-you pages). Default true. */
  indexable?: boolean
  /** Page-specific share image in public/ (overrides site.seo.ogImage). */
  ogImage?: string
  ogImageAlt?: string
  /** Label in breadcrumbs (structured data). Defaults to nav label, then title. */
  breadcrumbLabel?: string
  /** Page-specific structured data built from VERIFIED facts only. */
  jsonLd?: (ctx: JsonLdContext) => object[]
  /**
   * Extra <link rel="preload"> tags – only for an LCP image the prerendered HTML does not contain
   * (CSS background-image, image added by JavaScript). Not for <ResponsiveImage priority>.
   */
  preload?: readonly PreloadLink[]
  /** "notFound" marks the single 404 page (rendered for every unknown URL, prerendered to 404.html). */
  kind?: 'page' | 'notFound'
}

export interface NavItem {
  label: string
  /** Router target: "/palvelut" or "/#palvelut". */
  to: string
  kind: 'page' | 'section'
  routeId: string
  sectionId?: string
}

const PATH_RE = /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/
const ID_RE = /^[a-z][a-z0-9-]*$/i

/**
 * "/palvelut/" → "/palvelut", "" → "/" (query, hash and trailing slashes removed).
 * Matching is case-sensitive like GitHub Pages: "/Palvelut" is a 404 on the server, so the client
 * must render the 404 page too (otherwise the hydrated page would not match 404.html).
 */
export function normalizePath(pathname: string): string {
  const path = (pathname.split(/[?#]/)[0] ?? '').replace(/\/{2,}/g, '/').replace(/\/+$/, '')
  return path || '/'
}

/** Strip the deployment base path ("/repo/") from a browser pathname. */
export function stripBase(pathname: string, basePath: string): string {
  const base = basePath.replace(/\/$/, '')
  if (base && (pathname === base || pathname.startsWith(`${base}/`))) return pathname.slice(base.length) || '/'
  return pathname
}

export function routeLocale(route: RouteDef, site: Pick<SiteConfig, 'defaultLocale'>): LocaleCode {
  return route.locale ?? site.defaultLocale
}

export function homePathFor(locale: LocaleCode, site: Pick<SiteConfig, 'defaultLocale'>): string {
  return locale === site.defaultLocale ? '/' : `/${locale}`
}

export function isIndexable(route: RouteDef): boolean {
  return route.kind !== 'notFound' && route.indexable !== false
}

/** The page routes (everything except the 404 page). */
export function pageRoutes<T extends RouteDef>(routes: readonly T[]): T[] {
  return routes.filter((r) => r.kind !== 'notFound')
}

export function notFoundRoute<T extends RouteDef>(routes: readonly T[]): T {
  const route = routes.find((r) => r.kind === 'notFound')
  if (!route) throw new Error('The route registry has no notFound route.')
  return route
}

/** Route id or translationKey that marks the privacy notice page (tietosuojaseloste). */
export const PRIVACY_KEY = 'privacy'

/**
 * The privacy notice page of a locale (falls back to the default-locale notice), or null when the
 * site has none – verify-deploy and the generic tests refuse that.
 */
export function privacyRouteFor<T extends RouteDef>(routes: readonly T[], locale: LocaleCode, site: Pick<SiteConfig, 'defaultLocale'>): T | null {
  const candidates = routes.filter((r) => r.id === PRIVACY_KEY || r.translationKey === PRIVACY_KEY)
  return candidates.find((r) => routeLocale(r, site) === locale) ?? candidates.find((r) => routeLocale(r, site) === site.defaultLocale) ?? null
}

export function matchRoute<T extends RouteDef>(routes: readonly T[], pathname: string): T | null {
  const path = normalizePath(pathname)
  return pageRoutes(routes).find((r) => r.path === path) ?? null
}

/** Full <title>: the template with %s replaced (the template itself when the title is empty). */
export function fullTitle(route: RouteDef, site: Pick<SiteConfig, 'seo'>): string {
  return site.seo.titleTemplate.replace('%s', route.title)
}

/** Language versions of a route (including itself), in site.locales order. */
export function alternatesOf<T extends RouteDef>(routes: readonly T[], route: T, site: Pick<SiteConfig, 'locales' | 'defaultLocale'>): T[] {
  if (!route.translationKey) return [route]
  const versions = pageRoutes(routes).filter((r) => r.translationKey === route.translationKey)
  return site.locales.map((l) => versions.find((r) => routeLocale(r, site) === l)).filter((r): r is T => Boolean(r))
}

/** Main navigation for a locale: pages ordered by nav.order, each followed by its nav sections. */
export function navItems(routes: readonly RouteDef[], locale: LocaleCode, site: Pick<SiteConfig, 'defaultLocale'>): NavItem[] {
  return pageRoutes(routes)
    .filter((r) => r.nav && routeLocale(r, site) === locale)
    .sort((a, b) => a.nav!.order - b.nav!.order)
    .flatMap((r) => [
      { label: r.nav!.label, to: r.path, kind: 'page' as const, routeId: r.id },
      ...(r.sections ?? [])
        .filter((s) => s.nav)
        .map((s) => ({ label: s.label, to: `${r.path}#${s.id}`, kind: 'section' as const, routeId: r.id, sectionId: s.id })),
    ])
}

/** Parent pages of a nested route that exist in the registry (for breadcrumbs). */
export function ancestorsOf<T extends RouteDef>(routes: readonly T[], route: T, site: Pick<SiteConfig, 'defaultLocale'>): T[] {
  const home = homePathFor(routeLocale(route, site), site)
  const segments = route.path.split('/').filter(Boolean)
  const chain: T[] = []
  const homeRoute = matchRoute(routes, home)
  if (homeRoute && route.path !== home) chain.push(homeRoute)
  for (let i = 1; i < segments.length; i++) {
    const path = `/${segments.slice(0, i).join('/')}`
    if (path === home) continue
    const parent = matchRoute(routes, path)
    if (parent) chain.push(parent)
  }
  return chain
}

/**
 * Validates the registry and returns it unchanged. Throws one error listing every problem, so
 * mistakes fail the build and the unit tests instead of production. Typed as RouteDef[] so an
 * inline registry gets contextual typing (autocompletion, excess-property checks) and works with
 * every helper.
 */
export function defineRoutes(routes: readonly RouteDef[], site: Pick<SiteConfig, 'defaultLocale' | 'locales'>): readonly RouteDef[] {
  const problems = validateRoutes(routes, site)
  if (problems.length) throw new Error(`Invalid route registry (src/routes.ts):\n- ${problems.join('\n- ')}`)
  return routes
}

export function validateRoutes(routes: readonly RouteDef[], site: Pick<SiteConfig, 'defaultLocale' | 'locales'>): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const paths = new Set<string>()
  const titles = new Map<string, string>()

  for (const r of routes) {
    const where = `route "${r.id}"`
    if (!ID_RE.test(r.id)) problems.push(`${where}: id must start with a letter and contain only letters, digits and "-"`)
    if (ids.has(r.id)) problems.push(`${where}: duplicate id`)
    ids.add(r.id)
    if (!r.title.trim()) problems.push(`${where}: empty title`)
    if (!r.description.trim()) problems.push(`${where}: empty description`)
    const locale = r.locale ?? site.defaultLocale
    if (!site.locales.includes(locale)) problems.push(`${where}: locale "${locale}" is not in site.locales`)
    for (const s of r.sections ?? []) {
      if (!ID_RE.test(s.id)) problems.push(`${where}: invalid section id "${s.id}"`)
    }
    if (new Set((r.sections ?? []).map((s) => s.id)).size !== (r.sections ?? []).length) problems.push(`${where}: duplicate section ids`)
    if (r.kind === 'notFound') continue

    if (!PATH_RE.test(r.path)) problems.push(`${where}: path "${r.path}" must be lowercase a–z/0–9/"-" segments, start with "/" and have no trailing slash`)
    if (paths.has(r.path)) problems.push(`${where}: duplicate path "${r.path}"`)
    paths.add(r.path)
    const first = r.path.split('/')[1] ?? ''
    if (locale !== site.defaultLocale && first !== locale) problems.push(`${where}: ${locale} routes must live under "/${locale}"`)
    if (locale === site.defaultLocale && (site.locales as readonly string[]).includes(first) && first !== site.defaultLocale) {
      problems.push(`${where}: default-locale route uses the "/${first}" prefix of another locale`)
    }
    if (isIndexable(r)) {
      const other = titles.get(r.title)
      if (other) problems.push(`${where}: title duplicates route "${other}"`)
      titles.set(r.title, r.id)
    }
  }

  const notFound = routes.filter((r) => r.kind === 'notFound')
  if (notFound.length !== 1) problems.push(`exactly one route must have kind "notFound" (found ${notFound.length})`)

  for (const locale of site.locales) {
    const home = homePathFor(locale, site)
    const homeRoute = routes.find((r) => r.kind !== 'notFound' && r.path === home)
    if (!homeRoute) {
      problems.push(`locale "${locale}" has no home route at "${home}"`)
      continue
    }
    const nav = routes
      .filter((r) => r.kind !== 'notFound' && r.nav && (r.locale ?? site.defaultLocale) === locale)
      .sort((a, b) => a.nav!.order - b.nav!.order)
    if (nav.length && nav[0] !== homeRoute) problems.push(`locale "${locale}": the home page must be the first main navigation item`)
    if (locale === 'fi' && homeRoute.nav && homeRoute.nav.label !== 'Etusivu') {
      problems.push('the Finnish home page navigation label must be "Etusivu"')
    }
  }

  const byKey = new Map<string, Set<string>>()
  for (const r of routes) {
    if (!r.translationKey || r.kind === 'notFound') continue
    const locale = r.locale ?? site.defaultLocale
    const seen = byKey.get(r.translationKey) ?? new Set<string>()
    if (seen.has(locale)) problems.push(`translationKey "${r.translationKey}" has two ${locale} routes`)
    seen.add(locale)
    byKey.set(r.translationKey, seen)
  }
  return problems
}

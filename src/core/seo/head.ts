/**
 * Builds every <head> tag of a route from the route registry and site.config.ts. The same pure
 * function feeds the prerendered HTML (scripts/prerender.mjs) and client-side navigation
 * (HeadManager), so both always agree.
 *
 * Demo:       noindex, nofollow on every page · no canonical · no hreflang (the demo never claims
 *             to be the official site; robots.txt still allows crawling so the noindex is seen).
 * Production: index, follow on indexable pages · canonical + hreflang to the production URL.
 */
import type { SiteConfig, SiteMode } from '../../../site.config'
import { LOCALE_META } from '../i18n/locales'
import { absoluteUrl } from '../urls'
import {
  alternatesOf,
  ancestorsOf,
  fullTitle,
  homePathFor,
  isIndexable,
  routeLocale,
  type RouteDef,
} from '../routing/routes'
import { breadcrumbJsonLd, businessJsonLd } from './jsonld'

export interface HeadTag {
  tag: 'meta' | 'link' | 'script'
  attrs: Record<string, string>
  /** Text content (JSON-LD). */
  children?: string
}

export interface HeadInput {
  route: RouteDef
  routes: readonly RouteDef[]
  site: SiteConfig
  mode: SiteMode
  /** Absolute site root URL of this build (ends with "/"). */
  siteUrl: string
  /** Deployment base path, for preload hrefs of public/ files. */
  basePath: string
}

export interface HeadResult {
  title: string
  lang: string
  robots: string
  canonical: string | null
  tags: HeadTag[]
}

export function robotsFor(route: RouteDef, mode: SiteMode): string {
  if (mode === 'production' && isIndexable(route)) return 'index, follow'
  return mode === 'production' ? 'noindex, follow' : 'noindex, nofollow'
}

export function pageUrl(path: string, siteUrl: string): string {
  return absoluteUrl(path === '/' ? '' : path, siteUrl)
}

export function buildHead({ route, routes, site, mode, siteUrl, basePath }: HeadInput): HeadResult {
  const locale = routeLocale(route, site)
  const title = fullTitle(route, site)
  const robots = robotsFor(route, mode)
  const notFound = route.kind === 'notFound'
  const url = notFound ? null : pageUrl(route.path, siteUrl)
  const canonical = mode === 'production' && isIndexable(route) && url ? url : null
  const tags: HeadTag[] = []
  const meta = (attrs: Record<string, string>) => tags.push({ tag: 'meta', attrs })
  const link = (attrs: Record<string, string>) => tags.push({ tag: 'link', attrs })

  meta({ name: 'description', content: route.description })
  meta({ name: 'robots', content: robots })
  if (canonical) link({ rel: 'canonical', href: canonical })

  const alternates = notFound ? [route] : alternatesOf(routes, route, site)
  if (canonical && alternates.length > 1) {
    for (const alt of alternates) {
      link({ rel: 'alternate', hreflang: LOCALE_META[routeLocale(alt, site)].htmlLang, href: pageUrl(alt.path, siteUrl) })
    }
    const fallback = alternates.find((a) => routeLocale(a, site) === site.defaultLocale) ?? alternates[0]
    link({ rel: 'alternate', hreflang: 'x-default', href: pageUrl(fallback.path, siteUrl) })
  }

  const image = route.ogImage ?? site.seo.ogImage
  const imageUrl = image ? absoluteUrl(image, siteUrl) : ''
  meta({ property: 'og:type', content: 'website' })
  meta({ property: 'og:locale', content: LOCALE_META[locale].ogLocale })
  for (const alt of alternates) {
    if (alt !== route) meta({ property: 'og:locale:alternate', content: LOCALE_META[routeLocale(alt, site)].ogLocale })
  }
  meta({ property: 'og:site_name', content: site.name })
  meta({ property: 'og:title', content: title })
  meta({ property: 'og:description', content: route.description })
  if (url) meta({ property: 'og:url', content: url })
  if (imageUrl) {
    meta({ property: 'og:image', content: imageUrl })
    const alt = route.ogImageAlt ?? site.seo.ogImageAlt
    if (alt) meta({ property: 'og:image:alt', content: alt })
  }
  meta({ name: 'twitter:card', content: imageUrl ? 'summary_large_image' : 'summary' })

  for (const p of route.preload ?? []) {
    const attrs: Record<string, string> = { rel: 'preload', as: p.as }
    if (p.href) attrs.href = `${basePath}${p.href.replace(/^\/+/, '')}`
    if (p.type) attrs.type = p.type
    if (p.imagesrcset) attrs.imagesrcset = p.imagesrcset
    if (p.imagesizes) attrs.imagesizes = p.imagesizes
    if (p.as === 'font') attrs.crossorigin = ''
    if (p.as === 'image') attrs.fetchpriority = 'high'
    link(attrs)
  }

  // Structured data: the business on home pages, breadcrumbs on subpages, plus page-specific data.
  const jsonLd: object[] = []
  if (!notFound && url) {
    if (route.path === homePathFor(locale, site)) {
      const business = businessJsonLd(site, siteUrl, imageUrl || undefined)
      if (business) jsonLd.push(business)
    } else {
      const trail = [...ancestorsOf(routes, route, site), route]
      jsonLd.push(
        breadcrumbJsonLd(trail.map((r) => ({ name: r.breadcrumbLabel ?? r.nav?.label ?? r.title, url: pageUrl(r.path, siteUrl) }))),
      )
    }
    if (route.jsonLd) jsonLd.push(...route.jsonLd({ url, siteUrl, route }))
  }
  for (const data of jsonLd) {
    tags.push({ tag: 'script', attrs: { type: 'application/ld+json' }, children: JSON.stringify(data).replace(/</g, '\\u003c') })
  }

  return { title, lang: LOCALE_META[locale].htmlLang, robots, canonical, tags }
}

const escapeAttr = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Serialise tags for the prerendered HTML. data-head lets HeadManager replace them on navigation. */
export function renderHeadTags(result: HeadResult): string {
  const lines = [`<title>${escapeHtml(result.title)}</title>`]
  for (const t of result.tags) {
    const attrs = Object.entries({ ...t.attrs, 'data-head': '' })
      .map(([k, v]) => (v === '' ? k : `${k}="${escapeAttr(v)}"`))
      .join(' ')
    lines.push(t.tag === 'script' ? `<script ${attrs}>${t.children ?? ''}</script>` : `<${t.tag} ${attrs} />`)
  }
  return lines.join('\n    ')
}

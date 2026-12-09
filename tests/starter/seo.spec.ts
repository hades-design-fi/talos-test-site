import { expect, test } from '@playwright/test'
import { build, isIndexable, LOCALE_META, localeOf, navOf, notFound, openNav, pages, ready, titleOf, url, userClick } from './helpers'

const attr = (html: string, re: RegExp) => html.match(re)?.[1] ?? null
const robotsOf = (html: string) => attr(html, /<meta name="robots" content="([^"]*)"/)
const canonicalOf = (html: string) => attr(html, /<link rel="canonical" href="([^"]*)"/)
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')

test.describe('prerendered metadata', () => {
  test('every page has its own title, description, language, Open Graph data and valid JSON-LD', async ({ request }) => {
    const titles = new Set<string>()
    for (const route of pages) {
      const html = await (await request.get(url(route.path))).text()
      const title = decode(attr(html, /<title>([^<]*)<\/title>/) ?? '')
      expect(title, route.path).toBe(titleOf(route))
      expect(titles.has(title), `duplicate title ${title}`).toBe(false)
      titles.add(title)
      expect(decode(attr(html, /<meta name="description" content="([^"]*)"/) ?? ''), route.path).toBe(route.description)
      expect(attr(html, /<html lang="([^"]*)"/), route.path).toBe(LOCALE_META[localeOf(route)].htmlLang)
      expect(html).toContain('property="og:title"')
      expect(html).toContain('property="og:url"')
      expect((html.slice(html.indexOf('<body')).match(/<h1[\s>]/g) ?? []).length, route.path).toBe(1)
      for (const [, json] of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
        expect(() => JSON.parse(json), route.path).not.toThrow()
      }
    }
  })

  test('indexing directives match the mode (demo: noindex, no canonical; production: index + canonical)', async ({ request }) => {
    for (const route of pages) {
      const html = await (await request.get(url(route.path))).text()
      if (build.mode === 'demo') {
        expect(robotsOf(html), route.path).toBe('noindex, nofollow')
        expect(canonicalOf(html), route.path).toBeNull()
        expect(html, route.path).not.toContain('hreflang=')
      } else if (isIndexable(route)) {
        expect(robotsOf(html), route.path).toBe('index, follow')
        expect(canonicalOf(html), route.path).toBe(route.path === '/' ? build.siteUrl : `${build.siteUrl}${route.path.slice(1)}`)
      }
    }
    const html404 = await (await request.get(url('/ei-ole-olemassa'))).text()
    expect(robotsOf(html404)).toMatch(/^noindex/)
  })

  test('robots.txt allows crawling so the noindex directive can be read; sitemap only in production', async ({ request }) => {
    const robots = await (await request.get(url('/robots.txt'))).text()
    expect(robots).toMatch(/^Allow: \/$/m)
    expect(robots).not.toMatch(/^Disallow: \/\s*$/m)
    const sitemap = await request.get(url('/sitemap.xml'))
    if (build.mode === 'demo') expect(sitemap.status()).toBe(404)
    else expect(sitemap.status()).toBe(200)
    expect(notFound.kind).toBe('notFound')
  })

  test('client-side navigation updates the title, description and language', async ({ page }) => {
    const home = pages.find((r) => r.path === '/')!
    const target = navOf(home).find((i) => i.kind === 'page' && i.to !== '/')
    test.skip(!target, 'single-page site')
    await page.goto(url('/'))
    await ready(page)
    const nav = await openNav(page)
    await userClick(page, nav.locator('[data-nav-link]', { hasText: target!.label }).first())
    const route = pages.find((r) => r.path === target!.to)!
    await expect(page).toHaveTitle(titleOf(route))
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', route.description)
    await expect(page.locator('meta[name="description"]')).toHaveCount(1)
    await expect(page.locator('html')).toHaveAttribute('lang', LOCALE_META[localeOf(route)].htmlLang)
  })
})

/**
 * Writes static HTML for every route of src/routes.ts (called by scripts/build.mjs):
 *
 *   /             → index.html
 *   /palvelut     → palvelut.html          (GitHub Pages serves extensionless URLs from .html)
 *                 + palvelut/index.html    (the trailing-slash variant)
 *   unknown URLs  → 404.html               (served with HTTP 404; the app hydrates the 404 page)
 *
 * Every page gets meaningful HTML, its own <head> (title, description, robots, canonical, Open
 * Graph, hreflang, JSON-LD) and works for direct links and refreshes – no SPA redirect hacks.
 *
 * Also writes robots.txt, .nojekyll, and in production sitemap.xml and CNAME (custom domain).
 * Demo robots.txt ALLOWS crawling on purpose: crawlers must be able to read the noindex meta tag
 * (blocking with robots.txt alone could still get URLs indexed).
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const MARKERS = ['<!--head:start-->', '<!--head:end-->', '<!--app-->', '<html lang="']

async function write(file, content) {
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, content)
}

const escapeXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export async function prerender({ entry, distDir, log = console.log }) {
  const { render, headFor, routes, site, build, pageRoutes, notFoundRoute, isIndexable, alternatesOf, routeLocale, NOT_FOUND_PATH } = entry
  const template = await readFile(path.join(distDir, 'index.html'), 'utf8')
  for (const marker of MARKERS) {
    if (!template.includes(marker)) throw new Error(`index.html is missing the marker ${marker}`)
  }

  // Preload the fonts listed in site.config.ts → performance.preloadFonts (e.g. the H1 face).
  const assets = await readdir(path.join(distDir, 'assets')).catch(() => [])
  const fontPreloads = site.performance.preloadFonts
    .map((source) => {
      const file = assets.find((f) => f.endsWith('.woff2') && new RegExp(source).test(f))
      if (!file) log(`warn  no font file matches preloadFonts pattern ${source}`)
      return file
    })
    .filter(Boolean)
    .map((file) => `<link rel="preload" href="${build.basePath}assets/${file}" as="font" type="font/woff2" crossorigin />`)

  const pageHtml = async (route, location) => {
    const body = await render(location)
    const head = headFor(route)
    return template
      .replace(/<html lang="[^"]*">/, `<html lang="${head.lang}">`)
      .replace(/<!--head:start-->[\s\S]*?<!--head:end-->/, () => [...fontPreloads, head.html].join('\n    '))
      .replace('<!--app-->', () => body)
  }

  const pages = pageRoutes(routes)
  for (const route of pages) {
    const html = await pageHtml(route, route.path)
    const files = route.path === '/' ? ['index.html'] : [`${route.path.slice(1)}.html`, `${route.path.slice(1)}/index.html`]
    for (const file of files) await write(path.join(distDir, file), html)
  }
  await write(path.join(distDir, '404.html'), await pageHtml(notFoundRoute(routes), NOT_FOUND_PATH))

  const production = build.mode === 'production'
  const url = (p) => (p === '/' ? build.siteUrl : `${build.siteUrl}${p.slice(1)}`)

  if (production) {
    const indexable = pages.filter(isIndexable)
    const multilingual = site.locales.length > 1
    const entries = indexable.map((route) => {
      const alternates = multilingual ? alternatesOf(routes, route, site) : []
      const links =
        alternates.length > 1
          ? [
              ...alternates.map((a) => `    <xhtml:link rel="alternate" hreflang="${routeLocale(a, site)}" href="${escapeXml(url(a.path))}"/>`),
              `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(url((alternates.find((a) => routeLocale(a, site) === site.defaultLocale) ?? alternates[0]).path))}"/>`,
            ]
          : []
      return [`  <url>`, `    <loc>${escapeXml(url(route.path))}</loc>`, ...links, `  </url>`].join('\n')
    })
    await write(
      path.join(distDir, 'sitemap.xml'),
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${multilingual ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>\n${entries.join('\n')}\n</urlset>\n`,
    )
    await write(path.join(distDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${build.siteUrl}sitemap.xml\n`)
    const host = new URL(build.siteUrl).hostname
    if (!host.endsWith('.github.io') && host !== 'localhost' && host !== '127.0.0.1') await write(path.join(distDir, 'CNAME'), `${host}\n`)
  } else {
    await write(
      path.join(distDir, 'robots.txt'),
      'User-agent: *\nAllow: /\n\n# Concept demo – not an official website. Crawling is allowed so that crawlers can read the\n# <meta name="robots" content="noindex, nofollow"> on every page.\n',
    )
  }
  await write(path.join(distDir, '.nojekyll'), '')

  log(`Prerendered ${pages.length} routes + 404.html (${build.mode}, ${production ? 'indexable' : 'noindex'}) for ${build.siteUrl}`)
}

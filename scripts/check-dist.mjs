/**
 * Static QA of the built site (run after `npm run build`; also in CI). Mode-aware.
 *
 * Errors: app HTML not injected · leaked "undefined"/"NaN"/"[object Object]" · missing <title>,
 * description or <html lang> · not exactly one <h1> · duplicate titles/descriptions · broken
 * internal links, images or assets · <img> without alt · target=_blank without rel=noopener ·
 * invalid JSON-LD · demo pages without noindex or with canonical · production pages without
 * index/canonical, or with "Konseptidemo" · sitemap/robots/.nojekyll/404 problems ·
 * more than one fetchpriority="high" image on a page.
 *
 * Speed warning (replaces a speed-test round for demos): a phone LCP image over 110 kB (usually
 * sizes="100vw" instead of the frame width). Design effects (blur, animated masks, filters)
 * and the browser's own lazy loading are deliberately not checked: design quality comes first.
 *
 *   node scripts/check-dist.mjs [--dir dist]
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { resolveBuild } from '../src/config/build.ts'
import { isMain } from './lib/is-main.mjs'

/** Phone of the LCP-image budget: Lighthouse's mobile preset (412 CSS px wide, DPR 1.75). */
export const PHONE = { width: 412, dpr: 1.75 }
export const PHONE_LCP_IMAGE_BUDGET = 110 * 1024

/** A CSS length in px at viewport width vw: px, vw, rem/em (16 px) and calc() with + and -. */
export function cssLength(value, vw) {
  const v = value.trim()
  const calc = v.match(/^calc\((.*)\)$/)
  if (calc) {
    const terms = calc[1].trim().split(/\s+([+-])\s+/)
    let total = cssLength(terms[0], vw)
    for (let i = 1; i < terms.length && total !== null; i += 2) {
      const term = cssLength(terms[i + 1], vw)
      total = term === null ? null : terms[i] === '+' ? total + term : total - term
    }
    return total
  }
  const m = v.match(/^(-?\d*\.?\d+)(px|vw|rem|em)$/)
  if (!m) return null
  const n = Number(m[1])
  return m[2] === 'px' ? n : m[2] === 'vw' ? (n * vw) / 100 : n * 16
}

/** Slot width (px) of a sizes attribute at viewport width vw; null when it cannot be evaluated. */
export function slotWidth(sizes, vw) {
  for (const entry of sizes.split(',').map((e) => e.trim()).filter(Boolean)) {
    const m = entry.match(/^\((min|max)-width:\s*([\d.]+)(px|rem|em)\)\s+(.+)$/)
    if (m) {
      const limit = Number(m[2]) * (m[3] === 'px' ? 1 : 16)
      if (m[1] === 'min' ? vw >= limit : vw <= limit) return cssLength(m[4], vw)
    } else if (entry.startsWith('(')) return null
    else return cssLength(entry, vw)
  }
  return vw
}

/** The srcset candidate a browser picks: the smallest width covering slot × DPR. */
export function pickCandidate(srcset, need) {
  const candidates = srcset
    .split(/,\s+/)
    .map((c) => c.trim().split(/\s+/))
    .map(([url, w]) => ({ url, w: Number.parseInt(w ?? '', 10) }))
    .filter((c) => c.url && c.w > 0)
    .sort((a, b) => a.w - b.w)
  return candidates.find((c) => c.w >= need) ?? candidates.at(-1) ?? null
}

export function checkDist({ dir, mode, basePath, siteUrl }) {
  const errors = []
  const warnings = []
  const base = basePath

  /** All .html files under dir (relative, forward slashes). */
  const htmlFiles = (d = dir, prefix = '') =>
    readdirSync(d).flatMap((name) => {
      const full = path.join(d, name)
      const rel = prefix ? `${prefix}/${name}` : name
      if (statSync(full).isDirectory()) return name === 'assets' ? [] : htmlFiles(full, rel)
      return name.endsWith('.html') ? [rel] : []
    })

  /** Exists with exactly this letter case (GitHub Pages is case-sensitive, Windows is not). */
  const existsExact = (rel) => {
    let current = dir
    for (const segment of rel.split('/').filter(Boolean)) {
      if (!existsSync(current) || !readdirSync(current).includes(segment)) return false
      current = path.join(current, segment)
    }
    return statSync(current).isFile()
  }
  /** Does a path below the base resolve to a file the way GitHub Pages serves it? */
  const resolves = (sitePath) => {
    const clean = decodeURIComponent(sitePath.split(/[?#]/)[0]).replace(/^\/+/, '')
    if (clean === '') return existsSync(path.join(dir, 'index.html'))
    const candidates = [clean, `${clean.replace(/\/$/, '')}.html`, `${clean.replace(/\/$/, '')}/index.html`]
    return candidates.some(existsExact)
  }
  const local = (href) => {
    const path = href.split(/[?#]/)[0]
    // React Router renders the home path under a basename without the trailing slash
    // ("/repo", "/repo#section"); GitHub Pages redirects it to "/repo/" and keeps the fragment.
    if (path === base.replace(/\/$/, '')) return '/'
    return path.startsWith(base) ? `/${path.slice(base.length)}` : null
  }
  const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]
  const all = (html, re) => [...html.matchAll(re)].map((m) => m[0])

  /** Speed checks of one page (see the header comment). */
  const checkSpeed = (body, where) => {
    const priority = all(body, /<img\s[^>]*fetchpriority="high"[^>]*>/g)
    if (priority.length > 1) errors.push(`${where}: ${priority.length} images with fetchpriority="high" (only the LCP image may have it)`)
    for (const [, inner] of body.matchAll(/<picture[^>]*>([\s\S]*?)<\/picture>/g)) {
      const img = inner.match(/<img\s[^>]*>/)?.[0] ?? ''
      if (!/fetchpriority="high"/.test(img)) continue
      const source = inner.match(/<source\s[^>]*srcset="[^"]*"[^>]*>/)?.[0] ?? img
      const srcset = attr(source, 'srcset') ?? ''
      const slot = slotWidth(attr(source, 'sizes') ?? '100vw', PHONE.width)
      const url = srcset && slot !== null ? pickCandidate(srcset, slot * PHONE.dpr)?.url : attr(img, 'src')
      const rel = url ? local(url) : null
      if (!rel || !existsExact(rel)) continue
      const bytes = statSync(path.join(dir, rel)).size
      if (bytes > PHONE_LCP_IMAGE_BUDGET) {
        warnings.push(
          `${where}: phone LCP image ${rel} is ${Math.round(bytes / 1024)} kB (budget ${PHONE_LCP_IMAGE_BUDGET / 1024} kB at ${PHONE.width} px × ${PHONE.dpr}) – set sizes to the frame width (not 100vw) or compress the image`,
        )
      }
    }
  }

  if (!existsSync(dir)) return { errors: [`${dir} not found – run npm run build first`], warnings, pages: 0 }

  const files = htmlFiles()
  const titles = new Map()
  const descriptions = new Map()

  for (const file of files) {
    const html = readFileSync(path.join(dir, file), 'utf8')
    const where = file
    const notFound = file === '404.html'
    // x.html and x/index.html are the same page: count duplicates once.
    const primary = !file.endsWith('/index.html')

    if (html.includes('<!--app-->') || html.includes('<!--head:start-->')) errors.push(`${where}: prerender markers left in the HTML`)
    const body = html.slice(html.indexOf('<body'))
    if (/>\s*(undefined|null|NaN|\[object Object\])\s*</.test(body)) errors.push(`${where}: renders undefined/null/NaN/[object Object]`)

    const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim()
    if (!title) errors.push(`${where}: missing <title>`)
    const description = attr(html.match(/<meta[^>]*name="description"[^>]*>/)?.[0] ?? '', 'content')
    if (!description) errors.push(`${where}: missing meta description`)
    else if (description.length < 50 || description.length > 170) warnings.push(`${where}: description is ${description.length} characters (aim for 50–160)`)
    if (!/<html lang="[a-z]{2}(-[A-Z]{2})?">/.test(html)) errors.push(`${where}: missing <html lang>`)

    const h1 = (body.match(/<h1[\s>]/g) ?? []).length
    if (h1 !== 1) errors.push(`${where}: ${h1} <h1> elements (expected exactly 1)`)

    const robots = attr(html.match(/<meta[^>]*name="robots"[^>]*>/)?.[0] ?? '', 'content') ?? ''
    const canonical = html.match(/<link[^>]*rel="canonical"[^>]*>/)?.[0]
    if (mode === 'demo') {
      if (!robots.startsWith('noindex')) errors.push(`${where}: demo page without noindex`)
      if (canonical) errors.push(`${where}: demo page must not claim a canonical URL`)
      if (!/data-demo-notice/.test(body)) errors.push(`${where}: demo page without the footer "Konseptidemo" notice`)
    } else {
      if (/Konseptidemo/i.test(html)) errors.push(`${where}: production page contains "Konseptidemo"`)
      if (notFound) {
        if (!robots.startsWith('noindex')) errors.push(`${where}: 404 page must be noindex`)
      } else if (robots.startsWith('index')) {
        const href = attr(canonical ?? '', 'href') ?? ''
        if (!href.startsWith(siteUrl)) errors.push(`${where}: canonical "${href}" is not on ${siteUrl}`)
      }
    }
    if (primary && !notFound && robots.startsWith('index')) {
      if (title) titles.set(title, [...(titles.get(title) ?? []), file])
      if (description) descriptions.set(description, [...(descriptions.get(description) ?? []), file])
    }

    for (const json of [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1])) {
      try {
        JSON.parse(json)
      } catch {
        errors.push(`${where}: invalid JSON-LD`)
      }
    }

    for (const tag of all(body, /<a\s[^>]*>/g)) {
      const href = attr(tag, 'href') ?? ''
      if (/target="_blank"/.test(tag) && !/rel="[^"]*noopener/.test(tag)) errors.push(`${where}: target=_blank without rel="noopener": ${href}`)
      if (!href.startsWith('/') || href.startsWith('//')) continue
      const p = local(href)
      if (p === null) errors.push(`${where}: link outside the base path ${href}`)
      else if (!resolves(p)) errors.push(`${where}: broken link ${href}`)
    }

    for (const tag of all(body, /<img\s[^>]*>/g)) {
      if (!/\salt="/.test(tag)) errors.push(`${where}: <img> without alt: ${tag.slice(0, 80)}…`)
      const src = attr(tag, 'src') ?? ''
      if (src.startsWith('/') && !resolves(local(src) ?? src)) errors.push(`${where}: missing image ${src}`)
    }

    if (primary) checkSpeed(body, where)

    for (const tag of [...all(html, /<link\s[^>]*>/g), ...all(html, /<script\s[^>]*src="[^"]*"[^>]*>/g)]) {
      if (/rel="(canonical|alternate)"/.test(tag)) continue
      const href = attr(tag, 'href') ?? attr(tag, 'src') ?? ''
      if (!href.startsWith('/') || href.startsWith('//')) continue
      const p = local(href)
      if (p === null || !resolves(p)) errors.push(`${where}: missing asset ${href}`)
    }
  }

  for (const [title, where] of titles) if (where.length > 1) errors.push(`duplicate <title> "${title}": ${where.join(', ')}`)
  for (const [desc, where] of descriptions) if (where.length > 1) errors.push(`duplicate description "${desc.slice(0, 50)}…": ${where.join(', ')}`)

  for (const required of ['index.html', '404.html', 'robots.txt', '.nojekyll']) {
    if (!existsSync(path.join(dir, required))) errors.push(`missing ${required}`)
  }
  const robotsTxt = existsSync(path.join(dir, 'robots.txt')) ? readFileSync(path.join(dir, 'robots.txt'), 'utf8') : ''
  if (/^Disallow:\s*\/\s*$/m.test(robotsTxt)) errors.push('robots.txt blocks crawling – crawlers could not read noindex/canonical')
  if (mode === 'production') {
    const sitemap = path.join(dir, 'sitemap.xml')
    if (!existsSync(sitemap)) errors.push('missing sitemap.xml')
    else {
      for (const loc of [...readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])) {
        if (!loc.startsWith(siteUrl) || !resolves(loc.slice(siteUrl.length))) errors.push(`sitemap URL without a page: ${loc}`)
      }
    }
    if (!robotsTxt.includes('Sitemap:')) errors.push('robots.txt does not reference the sitemap')
  } else if (existsSync(path.join(dir, 'sitemap.xml'))) {
    errors.push('demo build contains sitemap.xml')
  }

  return { errors, warnings, pages: files.length }
}

if (isMain(import.meta.url)) {
  const i = process.argv.indexOf('--dir')
  const build = resolveBuild(process.env)
  const dir = path.resolve(i > -1 ? process.argv[i + 1] : build.outDir)
  const { errors, warnings, pages } = checkDist({ dir, mode: build.mode, basePath: build.basePath, siteUrl: build.siteUrl })
  for (const w of warnings) console.warn(`warn  ${w}`)
  for (const e of errors) console.error(`error ${e}`)
  console.log(`\ncheck-dist (${build.mode}): ${pages} HTML files, ${errors.length} errors, ${warnings.length} warnings`)
  process.exit(errors.length ? 1 : 0)
}

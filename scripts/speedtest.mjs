/**
 * SPEED TEST – Google Lighthouse lab measurement of the DEPLOYED site. Optional tool:
 * Prompt.md §15 no longer runs speed tests (speed rules + npm run check instead).
 *
 *   npm run speedtest                          the deployed demo/production URL of this build
 *   npm run speedtest -- --pages /,/palvelut   chosen paths (default: home + main navigation –
 *                                              add one page of every other page type, e.g. a
 *                                              service page, so no slower page type is left out)
 *   npm run speedtest -- --runs 5              runs per page (default 3, the median is reported)
 *   npm run speedtest -- --url http://127.0.0.1:4351/<repo>/   another base URL (e.g. preview)
 *
 * Measures the live site, not localhost: GitHub Pages' compression and CDN are part of the result.
 * Lighthouse "mobile" preset (simulated slow 4G, 4× CPU slowdown). One discarded warm-up run
 * removes the cold-start outlier. The pages are found from the live home page's main navigation
 * ([data-nav-link]), so the script needs no build.
 *
 * Writes docs/SPEED_TEST.md (summary table, settings, targets) – the source for the numbers in
 * docs/CONVERSION_MEASUREMENT.md and the customer report. Raw reports go to the temp folder.
 * Lighthouse is installed once outside the project (~/.hades-design/tools); Chromium comes from
 * the project's Playwright. Works for any project folder:
 *   node C:\VERKKOSIVUT\Starter\scripts\speedtest.mjs
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMain } from './lib/is-main.mjs'

export const LIGHTHOUSE_VERSION = '13.7.0'
/** Prompt.md §15 targets (lab): all must hold on every page for the numbers to go to customers. */
export const TARGETS = { performance: 90, lcpMs: 2500, tbtMs: 200, cls: 0.1 }
const TOOLS = path.join(os.homedir(), '.hades-design', 'tools', `lighthouse-${LIGHTHOUSE_VERSION}`)

export function median(values) {
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** Medians of one page's Lighthouse results (LHR JSON objects). */
export function summarise(pagePath, reports) {
  const ok = reports.filter((r) => !r.runtimeError && r.categories?.performance?.score != null)
  if (!ok.length) return { path: pagePath, runs: 0, error: reports[0]?.runtimeError?.message ?? 'no result' }
  const audit = (r, id) => r.audits[id].numericValue
  const cat = (r, id) => Math.round((r.categories[id]?.score ?? 0) * 100)
  return {
    path: pagePath,
    runs: ok.length,
    performance: median(ok.map((r) => cat(r, 'performance'))),
    accessibility: median(ok.map((r) => cat(r, 'accessibility'))),
    bestPractices: median(ok.map((r) => cat(r, 'best-practices'))),
    seo: median(ok.map((r) => cat(r, 'seo'))),
    fcpMs: median(ok.map((r) => audit(r, 'first-contentful-paint'))),
    lcpMs: median(ok.map((r) => audit(r, 'largest-contentful-paint'))),
    tbtMs: median(ok.map((r) => audit(r, 'total-blocking-time'))),
    cls: median(ok.map((r) => audit(r, 'cumulative-layout-shift'))),
    bytes: median(ok.map((r) => audit(r, 'total-byte-weight'))),
    performanceRange: [Math.min(...ok.map((r) => cat(r, 'performance'))), Math.max(...ok.map((r) => cat(r, 'performance')))],
    noindex: ok.some((r) => r.audits['is-crawlable']?.score === 0),
  }
}

export function meetsTargets(page) {
  return !page.error && page.performance >= TARGETS.performance && page.lcpMs <= TARGETS.lcpMs && page.tbtMs <= TARGETS.tbtMs && page.cls <= TARGETS.cls
}

const s = (ms) => `${(ms / 1000).toFixed(2)} s`

export function renderMarkdown({ baseUrl, date, pages, runs }) {
  const pass = pages.every(meetsTargets)
  const ok = pages.filter((p) => !p.error)
  const lines = [
    '# Speed test (lab measurement)',
    '',
    `Measured ${date} with Google Lighthouse ${LIGHTHOUSE_VERSION} on ${baseUrl} – mobile preset (simulated slow 4G, 4× CPU`,
    `slowdown), median of ${runs} runs per page after one discarded warm-up run. Lab data, not real visitors:`,
    'field data (Core Web Vitals of real users) exists only after the production launch.',
    '',
    `Targets (Prompt.md §15): performance ≥ ${TARGETS.performance}, LCP ≤ ${TARGETS.lcpMs / 1000} s, TBT ≤ ${TARGETS.tbtMs} ms, CLS ≤ ${TARGETS.cls}.`,
    `**Result: ${pass ? 'all pages meet the targets – the numbers may be quoted in the customer report.' : 'NOT all pages meet the targets – fix performance before quoting numbers to the customer.'}**`,
    '',
    '| Page | Performance | LCP | FCP | TBT | CLS | Weight | Accessibility | Best practices | SEO |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...pages.map((p) =>
      p.error
        ? `| \`${p.path}\` | failed: ${p.error} | | | | | | | | |`
        : `| \`${p.path}\` | ${p.performance}${p.performanceRange[0] !== p.performanceRange[1] ? ` (${p.performanceRange[0]}–${p.performanceRange[1]})` : ''} | ${s(p.lcpMs)} | ${s(p.fcpMs)} | ${Math.round(p.tbtMs)} ms | ${p.cls.toFixed(3)} | ${Math.round(p.bytes / 1024)} KB | ${p.accessibility} | ${p.bestPractices} | ${p.seo}${p.noindex ? ' (noindex)' : ''} |`,
    ),
    '',
  ]
  if (ok.length) {
    const range = (values, fmt) => {
      const [lo, hi] = [fmt(Math.min(...values)), fmt(Math.max(...values))]
      return lo === hi ? lo : `${lo}–${hi}`
    }
    const perf = range(ok.map((p) => p.performance), String)
    const lcp = range(ok.map((p) => p.lcpMs / 1000), (v) => v.toFixed(1).replace('.', ','))
    lines.push(
      `Summary for the customer report: performance ${perf}/100, main content visible in ${lcp} s,`,
      `largest layout shift ${Math.max(...ok.map((p) => p.cls)).toFixed(2)}.`,
    )
    if (ok.some((p) => p.noindex)) lines.push('', 'A low SEO score on a demo comes from its deliberate noindex and is not a site problem.')
    lines.push('')
  }
  return lines.join('\n')
}

/** Home + main navigation pages of the live site (same origin, no fragments), in order. */
export function navPaths(html, baseUrl) {
  const base = new URL(baseUrl)
  const paths = ['/']
  const nav = html.match(/<nav[^>]*data-nav="main"[\s\S]*?<\/nav>/)?.[0] ?? ''
  // Attribute order varies (React writes data-nav-link before href): read each <a> tag whole.
  for (const [tag] of nav.matchAll(/<a\s[^>]*>/g)) {
    const href = /\shref="([^"]*)"/.exec(tag)?.[1]
    if (!/\sdata-nav-link[\s=>]/.test(tag) || !href || href.includes('#')) continue
    const url = new URL(href, base)
    const pathname = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
    if (url.origin !== base.origin || !pathname.startsWith(base.pathname)) continue
    const p = `/${pathname.slice(base.pathname.length)}`.replace(/\/+$/, '') || '/'
    if (!paths.includes(p)) paths.push(p)
  }
  return paths
}

export function parseArgs(argv) {
  const get = (name) => {
    const i = argv.indexOf(name)
    return i === -1 ? undefined : argv[i + 1]
  }
  const runs = Number(get('--runs') ?? 3)
  if (!Number.isInteger(runs) || runs < 1 || runs > 9) throw new Error('--runs must be 1–9')
  return { url: get('--url'), pages: get('--pages')?.split(',').map((p) => p.trim()).filter(Boolean), runs, out: get('--out') }
}

function ensureLighthouse() {
  const cli = path.join(TOOLS, 'node_modules', 'lighthouse', 'cli', 'index.js')
  if (existsSync(cli)) return cli
  console.log(`Installing Lighthouse ${LIGHTHOUSE_VERSION} once into ${TOOLS} …`)
  mkdirSync(TOOLS, { recursive: true })
  writeFileSync(path.join(TOOLS, 'package.json'), '{ "private": true }\n')
  const npm = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund', `lighthouse@${LIGHTHOUSE_VERSION}`], {
    cwd: TOOLS,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (npm.status !== 0 || !existsSync(cli)) throw new Error('Lighthouse installation failed.')
  return cli
}

function chromePath(cwd) {
  const require = createRequire(path.join(cwd, 'package.json'))
  return require('@playwright/test').chromium.executablePath()
}

function runLighthouseOnce({ cli, chrome, url, file }) {
  const r = spawnSync(
    process.execPath,
    [cli, url, '--only-categories=performance,accessibility,best-practices,seo', '--output=json', `--output-path=${file}`, '--chrome-flags=--headless=new', '--quiet'],
    { env: { ...process.env, CHROME_PATH: chrome }, stdio: 'ignore', timeout: 180000 },
  )
  if (r.status !== 0 || !existsSync(file)) return { runtimeError: { message: `lighthouse exit ${r.status}` } }
  return JSON.parse(readFileSync(file, 'utf8'))
}

export async function run(argv, { cwd = process.cwd(), env = process.env, fetchImpl = fetch, lighthouse, log = console.log, now = new Date() } = {}) {
  const args = parseArgs(argv)
  let baseUrl = args.url
  if (!baseUrl) {
    const { resolveBuild } = await import(pathToFileURL(path.join(cwd, 'src', 'config', 'build.ts')).href)
    baseUrl = resolveBuild(env).siteUrl
  }
  if (!baseUrl.endsWith('/')) baseUrl += '/'
  let pages = args.pages
  if (!pages) {
    const res = await fetchImpl(baseUrl)
    if (!res.ok) throw new Error(`${baseUrl} answered HTTP ${res.status} – is the site deployed?`)
    pages = navPaths(await res.text(), baseUrl)
  }
  const measure =
    lighthouse ??
    (() => {
      const cli = ensureLighthouse()
      const chrome = chromePath(cwd)
      const tmp = mkdtempSync(path.join(os.tmpdir(), 'hades-speedtest-'))
      let n = 0
      return (url) => runLighthouseOnce({ cli, chrome, url, file: path.join(tmp, `run-${n++}.json`) })
    })()
  const urlOf = (p) => baseUrl + p.replace(/^\//, '')

  log(`Speed test of ${baseUrl}: ${pages.length} page(s) × ${args.runs} run(s) + warm-up`)
  await measure(urlOf(pages[0])) // warm-up: browser and caches start cold
  const results = []
  for (const p of pages) {
    const reports = []
    for (let i = 0; i < args.runs; i++) reports.push(await measure(urlOf(p)))
    const page = summarise(p, reports)
    results.push(page)
    log(page.error ? `  ${p}: failed (${page.error})` : `  ${p}: performance ${page.performance}, LCP ${s(page.lcpMs)}, TBT ${Math.round(page.tbtMs)} ms, CLS ${page.cls.toFixed(3)}`)
  }
  const date = now.toISOString().slice(0, 10)
  const markdown = renderMarkdown({ baseUrl, date, pages: results, runs: args.runs })
  const out = args.out ?? path.join(cwd, 'docs', 'SPEED_TEST.md')
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, markdown)
  const pass = results.every(meetsTargets)
  log(`${pass ? 'ok   ' : 'FAIL '} targets ${pass ? 'met on every page' : 'missed'} – written to ${path.relative(cwd, out) || out}`)
  return pass ? 0 : 1
}

if (isMain(import.meta.url)) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`speedtest: ${error.message}`)
      process.exit(1)
    })
}

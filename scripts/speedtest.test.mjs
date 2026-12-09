import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { median, meetsTargets, navPaths, parseArgs, renderMarkdown, run, summarise } from './speedtest.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-speedtest-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

/** A minimal Lighthouse result. */
const lhr = ({ perf = 0.99, lcp = 900, tbt = 100, cls = 0, seo = 0.63, crawlable = 0 } = {}) => ({
  categories: { performance: { score: perf }, accessibility: { score: 1 }, 'best-practices': { score: 1 }, seo: { score: seo } },
  audits: {
    'first-contentful-paint': { numericValue: 800 },
    'largest-contentful-paint': { numericValue: lcp },
    'total-blocking-time': { numericValue: tbt },
    'cumulative-layout-shift': { numericValue: cls },
    'total-byte-weight': { numericValue: 500 * 1024 },
    'is-crawlable': { score: crawlable },
  },
})

describe('speedtest', () => {
  it('reports medians, so one slow run does not decide the result', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([1, 2, 3, 10])).toBe(2.5)
    const page = summarise('/', [lhr({ perf: 0.75, tbt: 1300 }), lhr(), lhr({ perf: 1 })])
    expect(page).toMatchObject({ runs: 3, performance: 99, tbtMs: 100, performanceRange: [75, 100], noindex: true })
    expect(meetsTargets(page)).toBe(true)
  })

  it('applies the Prompt.md targets', () => {
    expect(meetsTargets(summarise('/', [lhr({ lcp: 2600 })]))).toBe(false)
    expect(meetsTargets(summarise('/', [lhr({ cls: 0.2 })]))).toBe(false)
    expect(meetsTargets(summarise('/', [lhr({ perf: 0.89 })]))).toBe(false)
    expect(meetsTargets(summarise('/', [{ runtimeError: { message: 'x' } }]))).toBe(false)
  })

  it('finds home + main navigation pages of the live site', () => {
    const html = `<header><nav aria-label="Päävalikko" data-nav="main"><ul>
      <li><a href="/demo/" data-nav-link="">Etusivu</a></li>
      <li><a href="/demo/palvelut" data-nav-link="">Palvelut</a></li>
      <li><a href="/demo/#yhteys" data-nav-link="">Yhteys</a></li>
      <li><a href="https://muu.fi/x" data-nav-link="">Muu</a></li>
    </ul></nav></header><footer><a href="/demo/tietosuojaseloste">Tietosuojaseloste</a></footer>`
    expect(navPaths(html, 'https://tili.github.io/demo/')).toEqual(['/', '/palvelut'])
    // React's attribute order, and the home link without a trailing slash (live Havefix markup).
    const react = `<nav aria-label="Päävalikko" data-nav="main" class="x"><ul>
      <li><a data-nav-link="" aria-current="page" class="a" href="/havefix-oy-demo" data-discover="true">Etusivu</a></li>
      <li><a data-nav-link="" class="b" href="/havefix-oy-demo/palvelut" data-discover="true">Palvelut</a></li>
      <li><a data-nav-link="" class="b" href="/havefix-oy-demo/usein-kysyttya">Usein kysyttyä</a></li>
    </ul></nav>`
    expect(navPaths(react, 'https://samijturunen01.github.io/havefix-oy-demo/')).toEqual(['/', '/palvelut', '/usein-kysyttya'])
  })

  it('renders the summary with the customer-report sentence and the verdict', () => {
    const md = renderMarkdown({ baseUrl: 'https://x/', date: '2026-12-03', runs: 3, pages: [summarise('/', [lhr()]), summarise('/a', [lhr({ lcp: 1750 })])] })
    expect(md).toContain('all pages meet the targets')
    expect(md).toContain('performance 99/100, main content visible in 0,9–1,8 s')
    expect(md).toContain('deliberate noindex')
    expect(renderMarkdown({ baseUrl: 'https://x/', date: 'd', runs: 1, pages: [summarise('/', [lhr({ perf: 0.5 })])] })).toContain('NOT all pages meet')
  })

  it('runs warm-up + runs per page and writes docs/SPEED_TEST.md', async () => {
    const lighthouse = vi.fn(async () => lhr())
    const out = path.join(tmp, 'SPEED_TEST.md')
    const code = await run(['--url', 'https://tili.github.io/demo', '--pages', '/,/palvelut', '--runs', '2', '--out', out], { lighthouse, log: () => {}, now: new Date('2026-12-03T10:00:00Z') })
    expect(code).toBe(0)
    expect(lighthouse.mock.calls.map((c) => c[0])).toEqual([
      'https://tili.github.io/demo/',
      'https://tili.github.io/demo/',
      'https://tili.github.io/demo/',
      'https://tili.github.io/demo/palvelut',
      'https://tili.github.io/demo/palvelut',
    ])
    expect(readFileSync(out, 'utf8')).toContain('Measured 2026-12-03')
    expect(() => parseArgs(['--runs', '0'])).toThrow(/1–9/)
  })
})

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { checkDist, cssLength, pickCandidate, slotWidth } from './check-dist.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-check-dist-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

let n = 0
function dist(files) {
  const dir = path.join(tmp, `d${n++}`)
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), content)
  }
  return dir
}
const html = ({ title = 'Sivu', robots = 'noindex, nofollow', head = '', body = '<h1>Otsikko</h1>' } = {}) =>
  `<!doctype html><html lang="fi"><head><title>${title}</title><meta name="description" content="Tämä on riittävän pitkä kuvaus testisivulle, yli viisikymmentä merkkiä." data-head /><meta name="robots" content="${robots}" data-head />${head}</head><body>${body}<footer><p data-demo-notice="">Konseptidemo</p></footer></body></html>`
const base = { '404.html': html({ title: '404' }), 'robots.txt': 'User-agent: *\nAllow: /\n', '.nojekyll': '' }
const demo = { mode: 'demo', basePath: '/repo/', siteUrl: 'https://o.github.io/repo/' }

describe('check-dist', () => {
  it('passes a valid demo build', () => {
    const dir = dist({
      ...base,
      'index.html': html({ body: '<h1>A</h1><a href="/repo/palvelut">P</a><a href="/repo#palvelut">S</a><a href="/repo">H</a><a href="/repo/palvelut?x=1#y">Q</a>' }),
      'palvelut.html': html({ title: 'P' }),
    })
    expect(checkDist({ dir, ...demo }).errors).toEqual([])
  })

  it('finds broken links, wrong-case links, missing alt, unsafe target=_blank, leaks and heading problems', () => {
    const dir = dist({
      ...base,
      'index.html': html({ body: '<h1>A</h1><h1>B</h1><a href="/repo/puuttuu">x</a><a href="/repo/Palvelut">y</a><img src="/repo/a.png"><a href="https://x.fi" target="_blank">z</a><p>undefined</p>' }),
      'palvelut.html': html({ title: 'P' }),
    })
    const text = checkDist({ dir, ...demo }).errors.join('\n')
    expect(text).toMatch(/2 <h1>/)
    expect(text).toMatch(/broken link \/repo\/puuttuu/)
    expect(text).toMatch(/broken link \/repo\/Palvelut/)
    expect(text).toMatch(/<img> without alt/)
    expect(text).toMatch(/target=_blank without rel/)
    expect(text).toMatch(/undefined/)
  })

  it('enforces the demo safeguards', () => {
    const dir = dist({
      ...base,
      'robots.txt': 'User-agent: *\nDisallow: /\n',
      'sitemap.xml': '<urlset/>',
      'index.html': html({ robots: 'index, follow', head: '<link rel="canonical" href="https://o.github.io/repo/" />' }).replace(/<footer>.*<\/footer>/, ''),
    })
    const text = checkDist({ dir, ...demo }).errors.join('\n')
    expect(text).toMatch(/without noindex[\s\S]*canonical[\s\S]*Konseptidemo/)
    expect(text).toMatch(/robots.txt blocks crawling/)
    expect(text).toMatch(/demo build contains sitemap.xml/)
  })

  it('evaluates sizes and srcset like a 412 px phone at DPR 1.75', () => {
    expect(cssLength('calc(100vw - 2.5rem)', 412)).toBe(372)
    expect(cssLength('calc(50vw + 10px - 1em)', 400)).toBe(194)
    expect(cssLength('min(100vw, 600px)', 412)).toBeNull()
    expect(slotWidth('(min-width: 1024px) 46vw, (min-width: 640px) calc(100vw - 4rem), calc(100vw - 2.5rem)', 412)).toBe(372)
    expect(slotWidth('(min-width: 1280px) 600px, 100vw', 1300)).toBe(600)
    expect(slotWidth('(max-width: 40rem) 100vw, 50vw', 412)).toBe(412)
    expect(slotWidth('(orientation: portrait) 50vw, 100vw', 412)).toBeNull()
    const srcset = 'a-480.webp 480w, a-720.webp 720w, a-960.webp 960w'
    expect(pickCandidate(srcset, 412 * 1.75).url).toBe('a-960.webp') // 100vw: 721 px > 720w
    expect(pickCandidate(srcset, 372 * 1.75).url).toBe('a-720.webp') // frame width
    expect(pickCandidate(srcset, 2000).url).toBe('a-960.webp')
  })

  it('warns about an oversized phone LCP image and leaves design effects alone', () => {
    const hero = (sizes) =>
      `<picture><source type="image/webp" srcset="/repo/images/h-720.webp 720w, /repo/images/h-960.webp 960w" sizes="${sizes}"><img src="/repo/images/h-960.jpg" alt="" loading="eager" fetchpriority="high"></picture>`
    const files = {
      ...base,
      'images/h-720.webp': Buffer.alloc(80 * 1024),
      'images/h-960.webp': Buffer.alloc(130 * 1024),
      'images/h-960.jpg': Buffer.alloc(10),
      'images/p.jpg': Buffer.alloc(10),
      'logo.svg': '<svg/>',
      // Blur on bars is a design choice, not a warning.
      'assets/a.css': '.bar{-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}',
    }
    // Plain lazy images (inside or outside <picture>) are fine.
    const lazy = '<picture class="absolute inset-0"><img src="/repo/images/p.jpg" alt="" loading="lazy"></picture><img src="/repo/images/p.jpg" alt="" loading="lazy">'
    const good = dist({ ...files, 'index.html': html({ body: `<h1>A</h1>${hero('calc(100vw - 2.5rem)')}${lazy}` }) })
    expect(checkDist({ dir: good, ...demo })).toMatchObject({ errors: [], warnings: [] })

    const bad = dist({
      ...files,
      'index.html': html({ body: `<h1>A</h1>${hero('100vw')}${hero('100vw')}${lazy}` }),
    })
    const { errors, warnings } = checkDist({ dir: bad, ...demo })
    expect(errors.join('\n')).toMatch(/2 images with fetchpriority="high"/)
    expect(warnings).toHaveLength(2) // one per oversized hero, nothing else
    expect(warnings.join('\n')).toMatch(/phone LCP image \/images\/h-960.webp is 130 kB/)
  })

  it('enforces the production rules', () => {
    const prod = { mode: 'production', basePath: '/', siteUrl: 'https://www.testi.fi/' }
    const dir = dist({
      ...base,
      'index.html': html({ robots: 'index, follow', head: '<link rel="canonical" href="https://muu.fi/" />' }),
    })
    const text = checkDist({ dir, ...prod }).errors.join('\n')
    expect(text).toMatch(/Konseptidemo/)
    expect(text).toMatch(/canonical "https:\/\/muu.fi\/" is not on/)
    expect(text).toMatch(/missing sitemap.xml/)
    expect(text).toMatch(/404 page must be noindex|robots.txt does not reference/)
  })
})

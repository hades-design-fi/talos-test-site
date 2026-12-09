import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  CELL_PADDING_PX,
  REPORT_CSS,
  allocateColumnWidths,
  buildDocument,
  buildReport,
  defaultPagesDir,
  estimateTableHeight,
  findInternalReferences,
  markdownToHtml,
  textOutsideMargins,
} from './report-pdf.mjs'

const sum = (a) => a.reduce((s, v) => s + v, 0)

const REPORT = `# Yritys Oy:n uusi verkkosivusto – mitä parannettiin ja miksi

Lyhyt johdanto, joka kertoo raportin tarkoituksen asiakkaalle.

| Osa-alue | Nykyisen verkkosivuston havainnot | Uudistuksessa toteutetut parannukset | Miksi asialla on merkitystä |
|---|---|---|---|
${Array.from({ length: 14 }, (_, i) => `| Osa-alue ${i + 1} | ${'Havainto nykyisestä sivustosta, joka kuvataan selkeästi. '.repeat(2)} | ${'Toteutettu parannus kerrotaan asiakkaalle ymmärrettävästi. '.repeat(3)} | ${'Hyöty liiketoiminnalle perustellaan. '.repeat(2)} |`).join('\n')}

## Kaupallisesti merkittävimmät parannukset

1. **Tarjouspyyntö verkossa.** Asiakas voi ottaa yhteyttä myös iltaisin.
2. **Hinnat näkyvissä.** Lisätietoja osoitteessa https://www.example.fi/hinnasto.json.
`

describe('markdownToHtml', () => {
  it('takes the title from the main heading and renders GFM tables with a header group', () => {
    const { title, body, startsWithHeading } = markdownToHtml(REPORT)
    expect(title).toBe('Yritys Oy:n uusi verkkosivusto – mitä parannettiin ja miksi')
    expect(startsWithHeading).toBe(true)
    expect(body).toContain('<thead>')
    expect(body).toContain('<th>Osa-alue</th>')
    expect(body).toContain('<strong>Tarjouspyyntö verkossa.</strong>')
  })

  it('reports a missing or late main heading', () => {
    expect(markdownToHtml('Teksti ensin.\n\n# Otsikko').startsWithHeading).toBe(false)
    expect(markdownToHtml('## Vain alaotsikko').title).toBe('')
    expect(markdownToHtml('\uFEFF# **Otsikko**').title).toBe('Otsikko')
  })
})

describe('buildDocument and REPORT_CSS', () => {
  it('prints A4 landscape in Finnish with the report title', () => {
    const html = buildDocument({ title: 'A & B <raportti>', body: '<p>x</p>' })
    expect(html).toContain('<html lang="fi">')
    expect(html).toContain('<title>A &amp; B &lt;raportti&gt;</title>')
    expect(REPORT_CSS).toMatch(/@page \{ size: A4 landscape;/)
  })

  it('uses the required type sizes, font and line height', () => {
    expect(REPORT_CSS).toMatch(/font-family: "Segoe UI"/)
    expect(REPORT_CSS).toMatch(/font-size: 11pt; line-height: 1\.4/)
    expect(REPORT_CSS).toMatch(/h1 \{ font-size: 24pt;/)
    expect(REPORT_CSS).toMatch(/h2 \{ font-size: 16pt;/)
    expect(REPORT_CSS).toMatch(/h3 \{ font-size: 14pt;/)
    expect(REPORT_CSS).toMatch(/thead \{ display: table-header-group; \}/)
    expect(REPORT_CSS).toMatch(/tr \{ break-inside: avoid;/)
  })

  it('is strictly monochrome and has no vertical table borders, shadows or gradients', () => {
    for (const [hex] of REPORT_CSS.matchAll(/#[0-9a-f]{3,6}\b/gi)) {
      const v = hex.length === 4 ? hex.slice(1).split('').map((c) => c + c) : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]
      expect(new Set(v.map((c) => c.toLowerCase())).size, hex).toBe(1)
    }
    expect(REPORT_CSS).not.toMatch(/rgb|hsl|gradient|shadow|border-(left|right)\s*:/i)
    for (const [, value] of REPORT_CSS.matchAll(/(?:^|[;{\s])color:\s*([^;}]+)/g)) expect(['#000', '#fff']).toContain(value.trim())
  })
})

describe('findInternalReferences', () => {
  const matches = (text, options) => findInternalReferences(text, options).map((r) => r.match)

  it('finds file names, repository paths, local paths and internal terms', () => {
    expect(matches('Vahvistettavat asiat (CONTENT_SOURCES.md).')).toEqual(['CONTENT_SOURCES.md'])
    expect(matches('Kuvat ovat kansiossa public/images/ ja docs/')).toEqual(['public/images/', 'docs/'])
    expect(matches('Tiedosto C:\\VERKKOSIVUT\\Yritys\\raportti.pdf')).toContain('C:\\VERKKOSIVUT\\Yritys\\raportti.pdf')
    expect(matches('Avaa file:///C:/temp/x.html')).toContain('file:///C:/temp/x.html')
    expect(matches('Katso README ja Prompt.md')).toEqual(expect.arrayContaining(['README', 'Prompt.md']))
    expect(matches('Koodi on GitHub-repositoriossa, ks. commit 43887f7.')).toEqual(['repositoriossa', 'commit'])
    expect(matches('Toteutus kuuluu Apollo-pakettiin.')).toEqual(['Apollo'])
    expect(matches('TODO: täydennä')).toEqual(['TODO'])
  })

  it('accepts ordinary customer text and web addresses', () => {
    const text =
      'Uusi sivusto osoitteessa https://www.yritys.fi/hinnasto.json ja www.yritys.fi/docs/. ' +
      'Hakukoneille on robots.txt ja sivustokartta. Hinta 49,90 €. Asiakas voi soittaa klo 8.00–16.00. ' +
      'WCAG 2.2 AA, Google-arvostelut 4,8/5.'
    expect(findInternalReferences(text)).toEqual([])
  })

  it('accepts exact matches that are allowed and gives context', () => {
    expect(matches('Apollo Kuljetus Oy', { allow: ['apollo'] })).toEqual([])
    const [ref] = findInternalReferences('Lisätiedot (ks. CONVERSION_MEASUREMENT.md).')
    expect(ref.reason).toBe('file name')
    expect(ref.context).toContain('Lisätiedot')
  })
})

describe('allocateColumnWidths', () => {
  const available = 1000
  const pad = CELL_PADDING_PX

  it('keeps the natural width when every column fits on one line', () => {
    const { widths, total, fits } = allocateColumnWidths({ columns: [{ min: 50, max: 80, avg: 70 }, { min: 40, max: 200, avg: 150 }] }, available)
    expect(widths).toEqual([80 + pad, 200 + pad])
    expect(total).toBeLessThan(available)
    expect(fits).toBe(true)
  })

  it('gives a short column its one-line width and shares the rest by content', () => {
    const columns = [
      { min: 70, max: 120, avg: 100 },
      { min: 90, max: 900, avg: 600 },
      { min: 90, max: 1500, avg: 1200 },
      { min: 90, max: 900, avg: 600 },
    ]
    const { widths, total } = allocateColumnWidths({ columns }, available)
    expect(total).toBeCloseTo(available, 5)
    expect(widths[0]).toBeCloseTo(120 + pad, 5)
    expect(widths[2]).toBeGreaterThan(widths[1])
    expect(widths[1]).toBeCloseTo(widths[3], 5)
  })

  it('never makes a column narrower than its longest word', () => {
    const columns = [
      { min: 300, max: 2000, avg: 10 },
      { min: 50, max: 3000, avg: 3000 },
    ]
    const { widths } = allocateColumnWidths({ columns }, available)
    expect(widths[0]).toBeGreaterThanOrEqual(300 + pad - 1e-9)
    expect(sum(widths)).toBeCloseTo(available, 5)
  })

  it('reports a table whose longest words cannot fit', () => {
    const columns = Array.from({ length: 4 }, () => ({ min: 400, max: 900, avg: 800 }))
    const { fits, total } = allocateColumnWidths({ columns }, available)
    expect(fits).toBe(false)
    expect(total).toBeCloseTo(available, 5)
  })

  it('moves width to the column whose long cells make the rows tall', () => {
    // Column 1 is short on average but has one very long cell; column 2 is long but uniform.
    const columns = [
      { min: 60, max: 3000, avg: 800 },
      { min: 60, max: 1300, avg: 1250 },
    ]
    const rows = [
      [3000, 1300],
      [200, 1250],
      [200, 1200],
    ]
    const start = allocateColumnWidths({ columns }, available)
    const refined = allocateColumnWidths({ columns, rows }, available)
    expect(sum(refined.widths)).toBeCloseTo(available, 5)
    expect(estimateTableHeight(refined.widths, rows)).toBeLessThan(estimateTableHeight(start.widths, rows))
  })

  it('handles an empty table', () => {
    expect(allocateColumnWidths({ columns: [] }, available)).toEqual({ widths: [], total: 0, fits: true })
  })
})

describe('textOutsideMargins', () => {
  const page = { widthPt: 841.89, heightPt: 595.28, items: [] }
  it('accepts text inside the margins and flags text beyond them', () => {
    const inside = { str: 'ok', x: 60, y: 100, w: 300, h: 11 }
    const right = { str: 'yli', x: 700, y: 100, w: 120, h: 11 }
    const top = { str: 'ylä', x: 60, y: 560, w: 50, h: 11 }
    expect(textOutsideMargins({ ...page, items: [inside] })).toEqual([])
    expect(textOutsideMargins({ ...page, items: [inside, right, top] })).toEqual([right, top])
  })
})

describe('defaultPagesDir', () => {
  it('is outside the project, stable and different per report', () => {
    const a = defaultPagesDir('C:/A/docs/REDESIGN_IMPROVEMENTS.md')
    expect(a.startsWith(os.tmpdir())).toBe(true)
    expect(defaultPagesDir('C:/A/docs/REDESIGN_IMPROVEMENTS.md')).toBe(a)
    expect(defaultPagesDir('C:/B/docs/REDESIGN_IMPROVEMENTS.md')).not.toBe(a)
  })
})

describe('buildReport (Chromium + pdf.js)', () => {
  let dir
  beforeAll(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'report-pdf-test-'))
  })
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('writes an A4 landscape PDF over several pages and one image per page, without errors', async () => {
    const input = path.join(dir, 'ok', 'REDESIGN_IMPROVEMENTS.md')
    await mkdir(path.dirname(input), { recursive: true })
    await writeFile(input, REPORT)
    const pagesDir = path.join(dir, 'ok-pages')
    const result = await buildReport({ input, pagesDir })

    expect(result.errors).toEqual([])
    expect(result.out).toBe(input.replace(/\.md$/, '.pdf'))
    const pdf = await readFile(result.out)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.toString('latin1')).toMatch(/\/MediaBox \[0 0 84[12]\.\d+ 59[45]\.\d+\]/)
    expect(result.pages).toBeGreaterThan(1)
    expect((await readdir(pagesDir)).sort()).toEqual(result.images.map((f) => path.basename(f)).sort())
    expect(result.title).toContain('uusi verkkosivusto')
  }, 120_000)

  it('flags colour, internal references and a missing main heading, but still writes the files', async () => {
    const input = path.join(dir, 'bad.md')
    await writeFile(input, 'Johdanto ilman otsikkoa ✅ 🚗\n\nLisätiedot: docs/CONTENT_SOURCES.md\n\n<p style="color:#d00">punainen</p>\n')
    const result = await buildReport({ input, pagesDir: path.join(dir, 'bad-pages') })

    expect(result.errors.some((e) => e.includes('no main heading'))).toBe(true)
    expect(result.errors.some((e) => e.includes('"docs/CONTENT_SOURCES.md"'))).toBe(true)
    expect(result.errors.some((e) => e.includes('contains colour'))).toBe(true)
    expect(existsSync(result.out)).toBe(true)
    expect(result.images).toHaveLength(1)
  }, 120_000)

  it('refuses a missing report', async () => {
    await expect(buildReport({ input: path.join(dir, 'missing.md') })).rejects.toThrow('Report not found')
  })
})

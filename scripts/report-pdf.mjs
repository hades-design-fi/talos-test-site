/**
 * Customer report PDF (npm run report:pdf): turns docs/REDESIGN_IMPROVEMENTS.md into
 * docs/REDESIGN_IMPROVEMENTS.pdf and renders every PDF page to a PNG for visual inspection.
 *
 *   npm run report:pdf -- [<report.md>] [--out <file.pdf>] [--pages <dir>] [--scale 2] [--allow <text>]
 *
 * Also works for a project that was not created from the starter: run it from the starter with
 * the project's report as the argument, e.g.
 *   node C:\VERKKOSIVUT\Starter\scripts\report-pdf.mjs "C:\VERKKOSIVUT\<Company>\docs\REDESIGN_IMPROVEMENTS.md"
 *
 * Layout (Prompt.md §3 "Customer-Facing Redesign Report & PDF Standards"): A4 landscape, white paper,
 * black text, strictly monochrome, like the default VS Code Markdown preview. Segoe UI (fallback
 * Helvetica Neue / Arial), main heading 24 pt, secondary headings 14–16 pt, body and tables 11 pt,
 * line height 1.4. Tables have only thin horizontal lines, column widths measured from their content,
 * the header row repeated on every page and rows kept whole where they fit on a page.
 *
 * Automatic checks (errors make the exit code 1; the PDF and the page images are still written so
 * they can be inspected):
 *   - internal references: file names, repository paths, local paths, internal prompt and package names;
 *   - colour: any coloured pixel on a rendered page (emoji, coloured raw HTML …);
 *   - text outside the page margins in the PDF, and content wider than the text area;
 *   - the report must start with a main heading (no cover page).
 * The automatic checks do not replace the mandatory visual inspection of every page image.
 *
 * Page images go to a temporary folder outside the project by default, so they never end up in Git.
 * Runs only on the developer machine (Playwright's Chromium); never part of the website build.
 */
/* global document, window -- used only inside functions that page.evaluate() runs in Chromium */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { Marked } from 'marked'
import { isMain } from './lib/is-main.mjs'

export const DEFAULT_INPUT = 'docs/REDESIGN_IMPROVEMENTS.md'

/** Page geometry in millimetres. A4 landscape. */
export const PAGE = { width: 297, height: 210, marginX: 18, marginY: 16 }
const MM_TO_PX = 96 / 25.4
const MM_TO_PT = 72 / 25.4
export const CONTENT_WIDTH_PX = (PAGE.width - 2 * PAGE.marginX) * MM_TO_PX
export const CONTENT_HEIGHT_PX = (PAGE.height - 2 * PAGE.marginY) * MM_TO_PX
/** Horizontal padding of a table cell in CSS px (5 pt + 5 pt), see REPORT_CSS. */
export const CELL_PADDING_PX = (10 * 96) / 72

export const FONT_STACK = '"Segoe UI", "Helvetica Neue", Arial, sans-serif'

export const REPORT_CSS = `
@page { size: A4 landscape; margin: ${PAGE.marginY}mm ${PAGE.marginX}mm; }
html { background: #fff; }
body {
  margin: 0; color: #000; background: #fff;
  font-family: ${FONT_STACK}; font-size: 11pt; line-height: 1.4;
  overflow-wrap: break-word; hyphens: manual;
  -webkit-font-smoothing: antialiased;
}
h1, h2, h3, h4, h5, h6 { font-weight: 700; color: #000; break-after: avoid; page-break-after: avoid; break-inside: avoid; }
h1 { font-size: 24pt; line-height: 1.25; margin: 0 0 12pt; padding-bottom: 6pt; border-bottom: 0.75pt solid #000; }
h2 { font-size: 16pt; line-height: 1.3; margin: 20pt 0 8pt; padding-bottom: 4pt; border-bottom: 0.5pt solid #b3b3b3; }
h3 { font-size: 14pt; line-height: 1.3; margin: 16pt 0 6pt; }
h4, h5, h6 { font-size: 11pt; margin: 12pt 0 4pt; }
p, ul, ol, blockquote, pre, table { margin: 0 0 8pt; }
p, li { orphans: 3; widows: 3; }
ul, ol { padding-left: 18pt; }
li { margin: 0 0 3pt; }
li > ul, li > ol { margin: 3pt 0 0; }
strong, b { font-weight: 700; }
a { color: #000; text-decoration: underline; text-decoration-thickness: 0.5pt; text-underline-offset: 1.5pt; }
hr { border: 0; border-top: 0.5pt solid #b3b3b3; margin: 14pt 0; }
blockquote { padding: 0 0 0 12pt; }
code, pre { font-family: Consolas, "Courier New", monospace; font-size: 10pt; }
pre { white-space: pre-wrap; }
img { max-width: 100%; }
table { border-collapse: collapse; border: 0; margin: 4pt 0 14pt; }
thead { display: table-header-group; }
tr { break-inside: avoid; page-break-inside: avoid; }
th, td { border: 0; padding: 5pt 5pt; text-align: left; vertical-align: top; font-size: 11pt; line-height: 1.4; }
th:first-child, td:first-child { padding-left: 0; }
th:last-child, td:last-child { padding-right: 0; }
th { font-weight: 700; border-bottom: 0.75pt solid #000; }
tbody tr + tr td { border-top: 0.5pt solid #b3b3b3; }
td > :last-child, th > :last-child { margin-bottom: 0; }
`

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** Markdown → { title, body, startsWithHeading }. The title is the text of the first level-1 heading. */
export function markdownToHtml(markdown) {
  const marked = new Marked({ gfm: true, breaks: false })
  const tokens = marked.lexer(markdown.replace(/^\uFEFF/, ''))
  const first = tokens.find((t) => t.type !== 'space')
  const h1 = tokens.find((t) => t.type === 'heading' && t.depth === 1)
  return {
    title: h1 ? h1.text.replace(/[*_`]/g, '').trim() : '',
    startsWithHeading: first?.type === 'heading' && first.depth === 1,
    body: marked.parser(tokens),
  }
}

/** The complete HTML document that is printed. */
export function buildDocument({ title, body, lang = 'fi' }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${REPORT_CSS}</style>
</head>
<body>
${body}
</body>
</html>
`
}

/**
 * Things a customer-facing report must never contain (Prompt.md §3). Each rule has a reason shown
 * in the error. `allow` lists exact matches to accept (a company that is really called "Apollo").
 */
export const INTERNAL_REFERENCE_RULES = [
  { re: /[\w.-]+\.(?:md|mdx|mjs|cjs|js|jsx|ts|tsx|json|ya?ml|toml|env|lock)\b/gi, reason: 'file name' },
  { re: /(?<![\w.:/-])(?:\.{1,2}\/)?(?:docs|src|public|scripts|tests|source-assets|node_modules|dist|apps-script|\.github)\/[\w./-]*/gi, reason: 'repository path' },
  { re: /\b[a-z]:\\[^\s]*/gi, reason: 'local file path' },
  { re: /\bfile:\/\/\S*/gi, reason: 'local file link' },
  { re: /\b(?:README|CLAUDE|CHANGELOG|Master Prompt|Prompt\.md|Resume\.md)\b/gi, reason: 'internal document' },
  { re: /\b(?:repositor\w*|commit\w*|npm|Vite|Vitest|Playwright|ESLint|TypeScript|Technical Starter)\b/gi, reason: 'internal development term' },
  { re: /\b(?:Hermes|Apollo|Zeus)\b/g, reason: 'internal package name' },
  { re: /\b(?:TODO|FIXME|TBD|lorem ipsum)\b/gi, reason: 'unfinished text' },
]

/** Finds internal references in customer-facing text. Returns [{ match, reason, context }]. */
export function findInternalReferences(text, { allow = [] } = {}) {
  const allowed = new Set(allow.map((a) => a.toLowerCase()))
  // Web addresses are fine (https://yritys.fi/hinnasto.json is not a repository file), so blank them first.
  const scanned = text.replace(/\bhttps?:\/\/[^\s)>\]]+|\bwww\.[^\s)>\]]+/gi, (m) => ' '.repeat(m.length))
  const found = []
  const seen = new Set()
  for (const { re, reason } of INTERNAL_REFERENCE_RULES) {
    for (const m of scanned.matchAll(re)) {
      const match = m[0].replace(/[.,;:)]+$/, '')
      if (allowed.has(match.toLowerCase())) continue
      const key = `${m.index}:${match}`
      if (seen.has(key)) continue
      seen.add(key)
      const start = Math.max(0, m.index - 40)
      const context = text.slice(start, m.index + match.length + 40).replace(/\s+/g, ' ').trim()
      found.push({ match, reason, context })
    }
  }
  return found
}

/**
 * Column widths from content. `table.columns`: [{ min, max, avg }] content widths in px without
 * padding (min = longest word, max = widest cell on one line, avg = mean one-line width of the
 * cells); `table.rows`: one-line content width of every cell, row by row (header row included).
 * Returns { widths, total, fits } in px, padding included.
 *
 * - A table whose columns all fit on one line keeps its natural width (no stretching).
 * - Otherwise the table spans the text area. Start: short columns (one line ≤ 20 % of the area)
 *   get their one-line width; the others share the rest in proportion to their average content.
 *   Then the widths are refined to minimise the estimated height of the whole table: a row is as
 *   tall as its tallest cell, so a column whose long cells make rows tall gets more room.
 * - No column is ever narrower than its longest word.
 * - fits = false when even the longest words do not fit (text will break inside words).
 */
export function allocateColumnWidths(table, available, padding = CELL_PADDING_PX) {
  const { columns, rows = [] } = table
  const n = columns.length
  if (!n) return { widths: [], total: 0, fits: true }
  const need = columns.map((c) => c.max + padding)
  const floor = columns.map((c) => Math.min(c.min, c.max) + padding)
  const sum = (a) => a.reduce((s, v) => s + v, 0)

  if (sum(need) <= available) return { widths: need, total: sum(need), fits: true }
  if (sum(floor) >= available) {
    const k = available / sum(floor)
    return { widths: floor.map((f) => f * k), total: available, fits: sum(floor) <= available + 0.5 }
  }

  const widths = new Array(n).fill(0)
  const fixed = new Array(n).fill(false)
  columns.forEach((_, i) => {
    if (need[i] <= available * 0.2) {
      widths[i] = need[i]
      fixed[i] = true
    }
  })
  // If the short columns alone leave too little room for the longest words of the others, size by floors instead.
  if (sum(widths) + sum(floor.filter((_, i) => !fixed[i])) > available) fixed.fill(false)

  // Water-filling: share the remaining width by average content, clamped to [floor, need].
  const flexible = () => columns.map((_, i) => i).filter((i) => !fixed[i])
  for (let round = 0; round <= n; round++) {
    const free = flexible()
    if (!free.length) break
    const remaining = available - sum(widths.filter((_, i) => fixed[i]))
    const weight = (i) => Math.max(columns[i].avg, 1)
    const totalWeight = sum(free.map(weight))
    let clamped = false
    for (const i of free) {
      const w = (remaining * weight(i)) / totalWeight
      if (w < floor[i]) {
        widths[i] = floor[i]
        fixed[i] = true
        clamped = true
      } else if (w > need[i]) {
        widths[i] = need[i]
        fixed[i] = true
        clamped = true
      } else {
        widths[i] = w
      }
    }
    if (!clamped) break
  }
  // Every column hit its one-line width: give the leftover to the descriptive columns.
  const leftover = available - sum(widths)
  if (leftover > 0.5) {
    const wide = columns.map((_, i) => i).filter((i) => need[i] > available * 0.2)
    const targets = wide.length ? wide : columns.map((_, i) => i)
    const base = sum(targets.map((i) => widths[i]))
    for (const i of targets) widths[i] += (leftover * widths[i]) / base
  }

  if (rows.length) refineForHeight(widths, rows, floor, padding)
  return { widths, total: sum(widths), fits: true }
}

/** Lines a cell needs at a column width (wrapping wastes some of every line, hence 0.92). */
const linesFor = (content, width, padding) => (content <= 0 ? 1 : Math.max(1, Math.ceil(content / (0.92 * Math.max(1, width - padding)) - 1e-9)))

/** Estimated table height in lines (row = tallest cell), with a continuous tie-breaker. */
export function estimateTableHeight(widths, rows, padding = CELL_PADDING_PX) {
  let lines = 0
  let smooth = 0
  for (const row of rows) {
    lines += Math.max(...row.map((c, i) => linesFor(c, widths[i], padding)))
    smooth += Math.max(...row.map((c, i) => c / Math.max(1, widths[i] - padding)))
  }
  return lines + smooth * 1e-3
}

/** Moves width between columns while that lowers the estimated table height (in place). */
function refineForHeight(widths, rows, floor, padding) {
  let best = estimateTableHeight(widths, rows, padding)
  for (const step of [64, 32, 16, 8, 4, 2]) {
    for (let guard = 0, improved = true; improved && guard < 500; guard++) {
      improved = false
      for (let a = 0; a < widths.length; a++) {
        for (let b = 0; b < widths.length; b++) {
          if (a === b || widths[a] - step < floor[a]) continue
          widths[a] -= step
          widths[b] += step
          const cost = estimateTableHeight(widths, rows, padding)
          if (cost < best - 1e-9) {
            best = cost
            improved = true
          } else {
            widths[a] += step
            widths[b] -= step
          }
        }
      }
    }
  }
}

/** In the page: content widths of every table column and of every cell. */
function measureTablesInPage() {
  const probe = document.createElement('div')
  probe.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;font:inherit;line-height:inherit'
  document.body.append(probe)
  const measure = (cell, mode) => {
    probe.style.width = mode
    probe.style.whiteSpace = mode === 'max-content' ? 'nowrap' : 'normal'
    probe.style.fontWeight = cell.tagName === 'TH' ? '700' : 'inherit'
    probe.innerHTML = cell.innerHTML
    return probe.getBoundingClientRect().width
  }
  const result = [...document.querySelectorAll('table')].map((table) => {
    const rows = [...table.rows]
    const count = Math.max(...rows.map((r) => r.cells.length))
    const columns = Array.from({ length: count }, () => ({ min: 0, max: 0, sum: 0, cells: 0 }))
    const cells = rows.map((row) => {
      const widths = new Array(count).fill(0)
      ;[...row.cells].forEach((cell, i) => {
        const col = columns[i]
        const max = measure(cell, 'max-content')
        widths[i] = max
        col.min = Math.max(col.min, measure(cell, 'min-content'))
        col.max = Math.max(col.max, max)
        if (cell.tagName === 'TD') {
          col.sum += max
          col.cells++
        }
      })
      return widths
    })
    return { columns: columns.map((c) => ({ min: c.min, max: c.max, avg: c.cells ? c.sum / c.cells : c.max })), rows: cells }
  })
  probe.remove()
  return result
}

/** In the page: fixed column widths (px) and the layout facts the checks need. */
function applyWidthsInPage({ tables, contentWidth, contentHeight }) {
  ;[...document.querySelectorAll('table')].forEach((table, t) => {
    const { widths, total } = tables[t]
    const colgroup = document.createElement('colgroup')
    for (const w of widths) {
      const col = document.createElement('col')
      col.style.width = `${((w / total) * 100).toFixed(3)}%`
      colgroup.append(col)
    }
    table.prepend(colgroup)
    table.style.tableLayout = 'fixed'
    table.style.width = `${((total / contentWidth) * 100).toFixed(3)}%`
  })
  const tallRows = [...document.querySelectorAll('tbody tr')]
    .filter((tr) => tr.getBoundingClientRect().height > contentHeight * 0.92)
    .map((tr) => tr.cells[0]?.textContent.trim().slice(0, 60) ?? '')
  const tooWide = [...document.body.querySelectorAll('*')]
    .filter((el) => el.getBoundingClientRect().right > contentWidth + 1)
    .map((el) => `<${el.tagName.toLowerCase()}> ${el.textContent.trim().slice(0, 60)}`)
  // Segoe UI present? A missing font measures exactly like the monospace fallback.
  const ctx = document.createElement('canvas').getContext('2d')
  const width = (font) => ((ctx.font = font), ctx.measureText('Hakukonenäkyvyys WMiil 0123').width)
  const segoe = width('16px "Segoe UI", monospace') !== width('16px monospace')
  return { tallRows, tooWide: tooWide.slice(0, 10), segoe }
}

/** Prints the HTML document to a PDF with Playwright's Chromium. */
export async function printReport(browser, html) {
  const page = await browser.newPage({ viewport: { width: Math.round(CONTENT_WIDTH_PX), height: Math.round(CONTENT_HEIGHT_PX) } })
  try {
    await page.emulateMedia({ media: 'print' })
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    const measured = await page.evaluate(measureTablesInPage)
    const tables = measured.map((table) => allocateColumnWidths(table, CONTENT_WIDTH_PX))
    const layout = await page.evaluate(applyWidthsInPage, { tables, contentWidth: CONTENT_WIDTH_PX, contentHeight: CONTENT_HEIGHT_PX })
    const pdf = await page.pdf({
      format: 'A4',
      landscape: true,
      preferCSSPageSize: true,
      printBackground: false,
      displayHeaderFooter: false,
      tagged: true,
      outline: true,
    })
    return { pdf, layout, tables }
  } finally {
    await page.close()
  }
}

/** In the page (pdf.js): renders every page to a PNG and returns its text items and coloured pixels. */
async function renderPagesInPage({ scale }) {
  // pdf.js is loaded by the page's module script (an import() here would be rewritten by test bundlers).
  const pdfjs = await window.pdfjsReady
  const doc = await pdfjs.getDocument({ url: '/report.pdf', isEvalSupported: false }).promise
  const pages = []
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvas, canvasContext: ctx, viewport, background: '#fff' }).promise
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let colored = 0
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      if (Math.max(r, g, b) - Math.min(r, g, b) > 24) colored++
    }
    const text = await page.getTextContent()
    pages.push({
      number: n,
      widthPt: base.width,
      heightPt: base.height,
      png: canvas.toDataURL('image/png'),
      colored,
      items: text.items.filter((it) => it.str?.trim()).map((it) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: it.height })),
      text: text.items.map((it) => it.str + (it.hasEOL ? '\n' : '')).join(''),
    })
  }
  return pages
}

const RENDER_PAGE = `<!DOCTYPE html><html><head><script>
window.pdfjsReady = new Promise((resolve) => { window.resolvePdfjs = resolve })
</script><script type="module">
import * as pdfjs from '/pdf.mjs'
pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.mjs'
window.resolvePdfjs(pdfjs)
</script></head><body></body></html>`

/** Renders every PDF page with pdf.js inside Chromium (no Python or native tools needed). */
export async function renderPdfPages(browser, pdf, { scale = 2 } = {}) {
  const require = createRequire(import.meta.url)
  const pdfjsDir = path.join(path.dirname(require.resolve('pdfjs-dist/package.json')), 'build')
  const page = await browser.newPage()
  try {
    await page.route('https://report.invalid/**', async (route) => {
      const name = new URL(route.request().url()).pathname
      if (name === '/') return route.fulfill({ contentType: 'text/html', body: RENDER_PAGE })
      if (name === '/report.pdf') return route.fulfill({ contentType: 'application/pdf', body: pdf })
      if (name === '/pdf.mjs' || name === '/pdf.worker.mjs') {
        return route.fulfill({ contentType: 'text/javascript', body: await readFile(path.join(pdfjsDir, name.slice(1))) })
      }
      return route.fulfill({ status: 404, body: '' })
    })
    await page.goto('https://report.invalid/')
    return await page.evaluate(renderPagesInPage, { scale })
  } finally {
    await page.close()
  }
}

/** Text items outside the page margins (with a 1.5 pt tolerance). */
export function textOutsideMargins(page, margins = { x: PAGE.marginX * MM_TO_PT, y: PAGE.marginY * MM_TO_PT }, tolerance = 1.5) {
  return page.items.filter(
    (it) =>
      it.x < margins.x - tolerance ||
      it.x + it.w > page.widthPt - margins.x + tolerance ||
      it.y < margins.y - tolerance ||
      it.y + it.h * 0.8 > page.heightPt - margins.y + tolerance, // baseline + ascent
  )
}

/** Default folder for page images: temporary, outside the project, one per report file. */
export function defaultPagesDir(input) {
  const id = createHash('sha256').update(path.resolve(input).toLowerCase()).digest('hex').slice(0, 10)
  return path.join(os.tmpdir(), 'hades-report-pages', `${path.basename(input, path.extname(input))}-${id}`)
}

/** Builds the PDF and the page images and runs the checks. Returns a summary; never throws on check failures. */
export async function buildReport({ input = DEFAULT_INPUT, out, pagesDir, scale = 2, allow = [], chromium } = {}) {
  if (!existsSync(input)) throw new Error(`Report not found: ${input}`)
  out ??= input.replace(/\.md$/i, '') + '.pdf'
  pagesDir ??= defaultPagesDir(input)
  if (!chromium) ({ chromium } = await import('@playwright/test'))

  const markdown = await readFile(input, 'utf8')
  const { title, body, startsWithHeading } = markdownToHtml(markdown)
  const errors = []
  const warnings = []
  if (!title) errors.push('The report has no main heading (# …). It must start with one; no cover page.')
  else if (!startsWithHeading) warnings.push('The report does not start with its main heading.')
  for (const ref of findInternalReferences(markdown, { allow })) {
    errors.push(`Internal reference (${ref.reason}) in the Markdown: "${ref.match}" – …${ref.context}…`)
  }

  const browser = await chromium.launch()
  let pages
  try {
    const { pdf, layout, tables } = await printReport(browser, buildDocument({ title: title || path.basename(input), body }))
    await mkdir(path.dirname(path.resolve(out)), { recursive: true })
    await writeFile(out, pdf)
    if (!layout.segoe) warnings.push('Segoe UI is not installed: the PDF uses the fallback font (Helvetica Neue / Arial). Generate the final PDF on Windows.')
    for (const row of layout.tallRows) warnings.push(`A table row is about as tall as a page and may be split: "${row}". Shorten its text.`)
    for (const el of layout.tooWide) errors.push(`Content wider than the text area: ${el}`)
    tables.forEach((t, i) => {
      if (!t.fits) errors.push(`Table ${i + 1} has too many columns or too long words to fit the page width.`)
    })
    pages = await renderPdfPages(browser, pdf, { scale })
  } finally {
    await browser.close()
  }

  await mkdir(pagesDir, { recursive: true })
  for (const name of await readdir(pagesDir)) if (/^page-\d+\.png$/.test(name)) await rm(path.join(pagesDir, name))
  const images = []
  for (const page of pages) {
    const file = path.join(pagesDir, `page-${String(page.number).padStart(2, '0')}.png`)
    await writeFile(file, Buffer.from(page.png.split(',')[1], 'base64'))
    images.push(file)
    if (page.colored > 20) errors.push(`Page ${page.number} contains colour (${page.colored} coloured pixels, e.g. an emoji or coloured HTML). The PDF must be monochrome.`)
    const outside = textOutsideMargins(page)
    if (outside.length) errors.push(`Page ${page.number}: text outside the page margins: "${outside[0].str.slice(0, 60)}"`)
    if (Math.abs(page.widthPt - 841.89) > 1 || Math.abs(page.heightPt - 595.28) > 1) {
      errors.push(`Page ${page.number} is ${page.widthPt.toFixed(0)}×${page.heightPt.toFixed(0)} pt, not A4 landscape (842×595 pt).`)
    }
  }
  const pdfText = pages.map((p) => p.text).join('\n')
  for (const ref of findInternalReferences(pdfText, { allow })) {
    const message = `Internal reference (${ref.reason}) in the PDF: "${ref.match}" – …${ref.context}…`
    if (!errors.some((e) => e.includes(`"${ref.match}"`))) errors.push(message)
  }

  return { input, out, title, pages: pages.length, images, pagesDir, errors, warnings }
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      pages: { type: 'string' },
      scale: { type: 'string', default: '2' },
      allow: { type: 'string', multiple: true, default: [] },
    },
  })
  try {
    const scale = Number(values.scale)
    if (!(scale >= 1.67 && scale <= 6)) throw new Error('--scale must be between 1.67 (120 dpi) and 6')
    const result = await buildReport({ input: positionals[0] ?? DEFAULT_INPUT, out: values.out, pagesDir: values.pages, scale, allow: values.allow })
    console.log(`PDF: ${path.resolve(result.out)} (${result.pages} page(s), A4 landscape) – "${result.title}"`)
    console.log(`Page images (${Math.round(scale * 72)} dpi) for the visual inspection:`)
    for (const file of result.images) console.log(`  ${file}`)
    for (const w of result.warnings) console.warn(`WARNING: ${w}`)
    for (const e of result.errors) console.error(`ERROR: ${e}`)
    if (result.errors.length) {
      console.error(`${result.errors.length} error(s). Fix the report, run this again and inspect every page.`)
      process.exit(1)
    }
    console.log('Automatic checks passed. Now inspect every page image (Prompt.md §3, visual quality assurance).')
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}

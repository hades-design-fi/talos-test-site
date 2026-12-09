/**
 * Visual review images (npm run review:shots) for Prompt.md §17 (visual, brand recognition and
 * commercial review) and §18 (viewport checks). Serves the existing build like GitHub Pages and writes,
 * to a temporary folder outside the project:
 *
 *   pages/<page>-<width>-<n>.jpg   every page at each width (default 1440 and 390), full length, split
 *                                  into readable segments; reduced motion, scroll reveals shown
 *   brand-check.jpg                the logo next to the home page's first screen at desktop and phone width
 *   intro.jpg                      first screen of the home page every 150 ms during the signature moment
 *
 *   npm run review:shots -- [--logo public/brand/logo.svg] [--widths 1440,390] [--out <dir>] [--dir dist]
 *
 * Prints the image paths, horizontal overflow and console errors per page (exit code 1 if any).
 * Run `npm run build` first. Inspect every image: the tool makes the review possible, it does not
 * replace it.
 */
/* global document, window -- used only inside functions that page.evaluate() runs in Chromium */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { normalizeBase, resolveBuild } from '../src/config/build.ts'
import { isMain } from './lib/is-main.mjs'

/** Route path of a built HTML file ("index.html" → "/", "palvelut/x.html" → "/palvelut/x"). */
export function routeFromHtml(rel) {
  const p = rel.replace(/\\/g, '/').replace(/\.html$/, '')
  if (p === 'index') return '/'
  return '/' + p.replace(/\/index$/, '')
}

/** Page routes of a build: every *.html except 404.html and the duplicate "x/index.html" of "x.html". */
export function listRoutes(files) {
  const set = new Set(files.map((f) => f.replace(/\\/g, '/')))
  const routes = []
  for (const f of [...set].sort()) {
    if (!f.endsWith('.html') || f === '404.html') continue
    if (f.endsWith('/index.html') && set.has(f.replace(/\/index\.html$/, '.html'))) continue
    routes.push(routeFromHtml(f))
  }
  return [...new Set(routes)]
}

/** Vertical segments [top, height] that cover `total` pixels in pieces of at most `max`. */
export function segments(total, max) {
  const out = []
  for (let top = 0; top < total; top += max) out.push([top, Math.min(max, total - top)])
  return out
}

export const slug = (route) => (route === '/' ? 'etusivu' : route.slice(1).replace(/\//g, '_'))

function walk(dir, base = dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full, base) : [path.relative(base, full)]
  })
}

async function startServer(dir, port) {
  const child = spawn(process.execPath, [path.resolve('scripts/serve-dist.mjs'), '--dir', dir, '--port', String(port)], { stdio: 'ignore' })
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/`)
      return child
    } catch {
      await new Promise((r) => setTimeout(r, 100))
    }
  }
  child.kill()
  throw new Error('The preview server did not start')
}

export async function reviewShots({ dir, widths = [1440, 390], out, logo, port = 4399 } = {}) {
  const build = resolveBuild(process.env)
  const root = path.resolve(dir ?? build.outDir)
  if (!existsSync(path.join(root, 'index.html'))) throw new Error(`${root} has no build – run npm run build first`)
  const base = normalizeBase(build.basePath)
  const outDir = out ?? path.join(os.tmpdir(), 'hades-review', `${path.basename(process.cwd())}-${createHash('sha1').update(process.cwd()).digest('hex').slice(0, 8)}`)
  await rm(outDir, { recursive: true, force: true })
  await mkdir(path.join(outDir, 'pages'), { recursive: true })

  const routes = listRoutes(walk(root))
  const server = await startServer(root, port)
  const { chromium } = await import('@playwright/test')
  const browser = await chromium.launch()
  const origin = `http://127.0.0.1:${port}`
  const href = (route) => origin + base + route.replace(/^\//, '')
  const problems = []
  const files = []
  const firstScreens = {}

  try {
    for (const width of widths) {
      const height = width < 600 ? 844 : 900
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', deviceScaleFactor: 1 })
      const page = await context.newPage()
      let errors = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (e) => errors.push(String(e)))
      for (const route of routes) {
        errors = []
        await page.goto(href(route), { waitUntil: 'networkidle' })
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 600) {
            window.scrollTo(0, y)
            await new Promise((r) => setTimeout(r, 40))
          }
          window.scrollTo(0, 0)
          for (const el of document.querySelectorAll('[data-reveal]')) el.setAttribute('data-reveal', 'in')
        })
        await page.waitForTimeout(300)
        if (route === '/') firstScreens[width] = await page.screenshot()
        const shot = await page.screenshot({ fullPage: true })
        const meta = await sharp(shot).metadata()
        const scale = width >= 1000 ? 0.5 : 0.8
        for (const [i, [top, h]] of segments(meta.height, width >= 1000 ? 1800 : 2000).entries()) {
          const file = path.join(outDir, 'pages', `${slug(route)}-${width}-${i + 1}.jpg`)
          await sharp(shot).extract({ left: 0, top, width: meta.width, height: h }).resize(Math.round(meta.width * scale)).jpeg({ quality: 72 }).toFile(file)
          files.push(file)
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        if (overflow > 0) problems.push(`${route} @ ${width}px: horizontal overflow ${overflow}px`)
        for (const e of errors) problems.push(`${route} @ ${width}px: console error – ${e.slice(0, 160)}`)
      }
      await context.close()
    }

    // Brand recognition check: the logo next to the first screen at desktop and phone width.
    const desk = firstScreens[widths[0]]
    const phone = firstScreens[widths.at(-1)]
    if (desk && phone) {
      const H = 450
      const parts = [await sharp(desk).resize({ height: H }).toBuffer(), await sharp(phone).resize({ height: H }).toBuffer()]
      if (logo && existsSync(logo)) {
        const mark = await sharp(path.resolve(logo), { density: 300 }).resize({ width: 360, height: 220, fit: 'inside' }).png().toBuffer()
        const m = await sharp(mark).metadata()
        parts.unshift(await sharp({ create: { width: 420, height: H, channels: 3, background: '#8a8a8a' } }).composite([{ input: mark, left: Math.round((420 - m.width) / 2), top: Math.round((H - m.height) / 2) }]).png().toBuffer())
      } else if (logo) problems.push(`logo file not found: ${logo}`)
      const metas = await Promise.all(parts.map((p) => sharp(p).metadata()))
      let left = 0
      const comps = parts.map((input, i) => {
        const c = { input, left, top: 0 }
        left += metas[i].width + 16
        return c
      })
      const file = path.join(outDir, 'brand-check.jpg')
      await sharp({ create: { width: left - 16, height: H, channels: 3, background: '#ffffff' } }).composite(comps).jpeg({ quality: 80 }).toFile(file)
      files.push(file)
    }

    // Signature moment: frames of the first screen without reduced motion.
    const context = await browser.newContext({ viewport: { width: widths[0], height: 900 }, reducedMotion: 'no-preference' })
    const page = await context.newPage()
    await page.goto(href('/'), { waitUntil: 'domcontentloaded' })
    const frames = []
    const start = Date.now()
    while (frames.length < 12) {
      frames.push({ t: Date.now() - start, png: await page.screenshot() })
      await page.waitForTimeout(150)
    }
    const introLeft = await page.evaluate(() => document.documentElement.classList.contains('intro'))
    await context.close()
    const W = 480
    const tiles = await Promise.all(frames.map((f) => sharp(f.png).resize(W).toBuffer()))
    const th = (await sharp(tiles[0]).metadata()).height
    const comps = []
    for (const [i, input] of tiles.entries()) {
      const x = (i % 3) * (W + 8)
      const y = Math.floor(i / 3) * (th + 28)
      comps.push({ input, left: x, top: y + 24 })
      comps.push({ input: Buffer.from(`<svg width="${W}" height="22"><text x="2" y="16" font-family="Arial" font-size="15" fill="#000">${frames[i].t} ms</text></svg>`), left: x, top: y })
    }
    const file = path.join(outDir, 'intro.jpg')
    await sharp({ create: { width: 3 * W + 16, height: 4 * (th + 28), channels: 3, background: '#ffffff' } }).composite(comps).jpeg({ quality: 78 }).toFile(file)
    files.push(file)
    if (introLeft) problems.push('html.intro is still set after ~2 s – call endIntro() when the signature moment has finished')
  } finally {
    await browser.close()
    server.kill()
  }
  return { outDir, files, problems, routes }
}

if (isMain(import.meta.url)) {
  const { values } = parseArgs({
    options: { dir: { type: 'string' }, widths: { type: 'string' }, out: { type: 'string' }, logo: { type: 'string' }, port: { type: 'string' } },
  })
  const widths = values.widths ? values.widths.split(',').map(Number) : undefined
  try {
    const r = await reviewShots({ dir: values.dir, widths, out: values.out, logo: values.logo, port: values.port ? Number(values.port) : undefined })
    console.log(`Review images for ${r.routes.length} page(s) in ${r.outDir}`)
    for (const f of r.files.filter((f) => !f.includes(`${path.sep}pages${path.sep}`))) console.log(`  ${f}`)
    console.log(`  ${path.join(r.outDir, 'pages')}  (${r.files.filter((f) => f.includes(`${path.sep}pages${path.sep}`)).length} page images)`)
    if (r.problems.length) {
      console.log('\nProblems:')
      for (const p of r.problems) console.log(`  ✗ ${p}`)
      process.exitCode = 1
    } else console.log('No overflow or console errors. Now inspect every image (Prompt.md §17).')
  } catch (e) {
    console.error(String(e?.message ?? e))
    process.exitCode = 1
  }
}

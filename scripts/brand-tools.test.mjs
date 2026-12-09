import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, expect, it } from 'vitest'
import { dominantColors, hex, parseRegion } from './brand-colors.mjs'
import { colorMask, compactSvg, maskBox, parseHex, trace } from './brand-trace.mjs'
import { faviconSvg, placeLogo, svgParts } from './brand-assets.mjs'
import { blurRegions, blurSigma, clampRegion } from './photo-prepare.mjs'
import { listRoutes, routeFromHtml, segments, slug } from './review-shots.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-brand-tools-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

const pixels = (rgbList) => Buffer.from(rgbList.flat())

it('measures dominant colours as exact means with their share', () => {
  const data = pixels([...Array(60).fill([250, 240, 19]), ...Array(30).fill([35, 31, 29]), ...Array(10).fill([252, 242, 21])])
  const colors = dominantColors(data, 3, { top: 4 })
  expect(colors[0].hex).toBe('#FAF013')
  expect(colors[0].share).toBeCloseTo(0.7, 2)
  expect(colors[1]).toEqual({ hex: '#231F1D', share: 0.3 })
  expect(hex([0, 128.4, 255])).toBe('#0080FF')
})

it('parses regions and colours strictly', () => {
  expect(parseRegion('1,2,30,40')).toEqual({ left: 1, top: 2, width: 30, height: 40 })
  expect(() => parseRegion('1,2,0,40')).toThrow()
  expect(parseHex('#FAF013')).toEqual([250, 240, 19])
  expect(() => parseHex('yellow')).toThrow()
})

it('masks pixels near the logo colour and finds their bounding box', () => {
  // 4×2 image: logo colour at (1,0) and (2,1), background elsewhere
  const bg = [255, 255, 255]
  const ink = [250, 240, 19]
  const mask = colorMask(pixels([bg, ink, bg, bg, bg, bg, ink, bg]), 3, ink, 90)
  expect(mask[1]).toBe(0)
  expect(mask[0]).toBe(255)
  expect(maskBox(mask, 4, 2)).toEqual({ left: 1, top: 0, width: 2, height: 2 })
  expect(maskBox(Buffer.alloc(4, 255), 2, 2)).toBeNull()
})

it('compacts potrace output into one even-odd path', () => {
  const svg = '<svg width="10" height="5" viewBox="0 0 10 5"><path d="M 1.234 2.000 L 3.456 4.5"/><path d="M 5 5 Z"/></svg>'
  expect(compactSvg(svg, '#000')).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 5" role="img"><path fill="#000" fill-rule="evenodd" d="M 1.2 2 L 3.5 4.5 M 5 5 Z"/></svg>\n')
})

let hasPotrace = true
try {
  createRequire(import.meta.url)('potrace')
} catch {
  hasPotrace = false
}

// potrace is installed on demand (npm i --no-save potrace@2.1.8), so this test runs only where it is.
it.skipIf(!hasPotrace)('traces a raster mark into an SVG that keeps its counter open', async () => {
  // A yellow square ring ("O" counter) on black
  const src = path.join(tmp, 'ring.png')
  const ring = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"><rect width="120" height="120" fill="#231F1D"/><path fill="#FAF013" fill-rule="evenodd" d="M20 20h80v80H20z M45 45v30h30V45z"/></svg>'
  await sharp(Buffer.from(ring)).png().toFile(src)
  const out = path.join(tmp, 'ring.svg')
  await trace(src, { color: '#FAF013', out, scale: 4 })
  const svg = readFileSync(out, 'utf8')
  expect(svg).toContain('fill-rule="evenodd"')
  const raster = await sharp(Buffer.from(svg)).resize(100, 100).flatten({ background: '#000000' }).raw().toBuffer()
  const at = (x, y) => raster[(y * 100 + x) * 3]
  expect(at(50, 50)).toBeLessThan(60) // the counter stays empty
  expect(at(12, 50)).toBeGreaterThan(200) // the ring is filled
})

it('places a part of a logo for the favicon, clipped to that part', () => {
  const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 100"><path d="M0 0h300v100H0z"/></svg>'
  expect(svgParts(logo).box).toEqual({ x: 0, y: 0, w: 300, h: 100 })
  const placed = placeLogo(logo, { left: 0, top: 0, width: 100, height: 100, mark: { x: 0, y: 0, w: 100, h: 100 } })
  expect(placed).toContain('<rect x="0" y="0" width="100" height="100"/>')
  expect(placed).toContain('scale(1.00000)')
  expect(faviconSvg(logo, { bg: '#123456' })).toMatch(/^<svg[^>]+viewBox="0 0 64 64"><rect[^>]+fill="#123456"/)
  expect(() => svgParts('<svg width="1"></svg>')).toThrow(/viewBox/)
})

it('clamps blur regions and makes the region unreadable', async () => {
  expect(clampRegion([90, 10, 120, 30], 100, 50)).toEqual({ left: 90, top: 10, width: 10, height: 20 })
  expect(clampRegion([120, 10, 130, 30], 100, 50)).toBeNull()
  expect(blurSigma({ width: 300, height: 90 })).toBe(30)
  const src = path.join(tmp, 'stripes.png')
  const stripes = Buffer.alloc(60 * 20 * 3)
  for (let x = 0; x < 60; x++) for (let y = 0; y < 20; y++) stripes.fill(x % 2 ? 255 : 0, (y * 60 + x) * 3, (y * 60 + x) * 3 + 3)
  await sharp(stripes, { raw: { width: 60, height: 20, channels: 3 } }).png().toFile(src)
  const { data: out, info } = await (await blurRegions(src, [[0, 0, 30, 20]])).raw().toBuffer({ resolveWithObject: true })
  const spread = (x0) => {
    const v = [...Array(10).keys()].map((i) => out[(10 * 60 + x0 + i) * info.channels])
    return Math.max(...v) - Math.min(...v)
  }
  expect(spread(10)).toBeLessThan(60) // blurred half: no stripes left
  expect(spread(40)).toBe(255) // untouched half
})

it('lists the page routes of a build and splits long screenshots', () => {
  expect(routeFromHtml('index.html')).toBe('/')
  expect(routeFromHtml('palvelut\\pesu.html')).toBe('/palvelut/pesu')
  expect(listRoutes(['index.html', '404.html', 'palvelut.html', 'palvelut/index.html', 'palvelut/pesu.html', 'palvelut/pesu/index.html', 'robots.txt'])).toEqual([
    '/',
    '/palvelut',
    '/palvelut/pesu',
  ])
  expect(segments(4000, 1800)).toEqual([
    [0, 1800],
    [1800, 1800],
    [3600, 400],
  ])
  expect(slug('/')).toBe('etusivu')
  expect(slug('/palvelut/pesu')).toBe('palvelut_pesu')
})

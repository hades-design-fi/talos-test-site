/**
 * Recreates a raster logo or wordmark as clean SVG (npm run brand:trace) – Prompt.md §5: use the
 * authentic logo; when only a raster exists, recreate it accurately as SVG. Traces the real artwork
 * (potrace), so shapes, proportions, counters and negative space stay the company's own.
 *
 *   npm run brand:trace -- <image> --color <#hex> [--region x,y,width,height] [--out public/brand/logo.svg]
 *                          [--fill <#hex>] [--tolerance 90] [--scale 6]
 *
 *   --color      the logo colour to trace (measure it first: npm run brand:colors)
 *   --region     the part of the image that holds the logo (pixels); cropped to the artwork with a margin
 *   --fill       fill colour of the SVG (default: --color); write a second file for a one-colour version
 *   --tolerance  how far (RGB distance) a pixel may be from --color and still count as logo
 *
 * Writes the SVG and a preview PNG (on a contrasting background, in a temporary folder). Compare the
 * preview with the original: letter counters must be open, edges clean (Prompt.md §5). Multi-colour
 * logos: trace each colour separately and combine the paths.
 *
 * potrace is installed on demand, not kept in package.json: `npm i --no-save potrace@2.1.8`. Its image
 * library carries npm-audit advisories (HTTP client, irrelevant for local files) that would otherwise
 * show as Dependabot alerts in every customer repository. GPL-2.0, development only, never bundled.
 */
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { parseRegion } from './brand-colors.mjs'
import { isMain } from './lib/is-main.mjs'

const require = createRequire(import.meta.url)

export const parseHex = (s) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(s ?? '')
  if (!m) throw new Error(`Not a #rrggbb colour: ${s}`)
  return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16))
}

/** Grayscale mask (0 = logo, 255 = background) by distance to the logo colour, with soft edges. */
export function colorMask(data, channels, rgb, tolerance) {
  const out = Buffer.alloc(data.length / channels)
  for (let p = 0; p < out.length; p++) {
    const i = p * channels
    const alpha = channels === 4 ? data[i + 3] / 255 : 1
    const d = Math.hypot(data[i] - rgb[0], data[i + 1] - rgb[1], data[i + 2] - rgb[2])
    const ink = Math.max(0, Math.min(1, 1.5 - d / tolerance)) * alpha
    out[p] = Math.round(255 * (1 - ink))
  }
  return out
}

/** Bounding box of the dark (logo) pixels of a mask, or null. */
export function maskBox(mask, width, height, threshold = 128) {
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (mask[y * width + x] < threshold) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }
}

/** One compact path from potrace output, coordinates rounded to 0.1. */
export function compactSvg(svg, fill) {
  const vb = /viewBox="([^"]+)"/.exec(svg)?.[1] ?? `0 0 ${/width="(\d+)"/.exec(svg)[1]} ${/height="(\d+)"/.exec(svg)[1]}`
  const d = [...svg.matchAll(/ d="([^"]+)"/g)].map((m) => m[1].replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n) * 10) / 10))).join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" role="img"><path fill="${fill}" fill-rule="evenodd" d="${d}"/></svg>\n`
}

export async function trace(file, { color, region, out = 'public/brand/logo.svg', fill, tolerance = 90, scale = 6 }) {
  const rgb = parseHex(color)
  let img = sharp(file).ensureAlpha()
  if (region) img = img.extract(region)
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true })
  const mask = colorMask(data, info.channels, rgb, tolerance)
  const box = maskBox(mask, info.width, info.height)
  if (!box) throw new Error(`No pixels close to ${color} – check --color, --region or --tolerance`)
  const pad = 3
  const crop = {
    left: Math.max(0, box.left - pad),
    top: Math.max(0, box.top - pad),
    width: Math.min(info.width - Math.max(0, box.left - pad), box.width + 2 * pad),
    height: Math.min(info.height - Math.max(0, box.top - pad), box.height + 2 * pad),
  }
  const big = await sharp(mask, { raw: { width: info.width, height: info.height, channels: 1 } })
    .extract(crop)
    .resize(crop.width * scale, crop.height * scale, { kernel: 'lanczos3' })
    .blur(1.2)
    .png()
    .toBuffer()
  let potrace
  try {
    potrace = require('potrace')
  } catch {
    throw new Error('potrace is not installed. Run once: npm i --no-save potrace@2.1.8')
  }
  const raw = await new Promise((resolve, reject) =>
    potrace.trace(big, { threshold: 128, turdSize: Math.round(1.2 * scale * scale), optTolerance: 0.4, alphaMax: 1 }, (err, svg) => (err ? reject(err) : resolve(svg))),
  )
  const svg = compactSvg(raw, fill ?? color)
  mkdirSync(path.dirname(path.resolve(out)), { recursive: true })
  writeFileSync(out, svg)
  const lum = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000
  const preview = path.join(os.tmpdir(), 'hades-brand', `${path.basename(out, '.svg')}-preview.png`)
  mkdirSync(path.dirname(preview), { recursive: true })
  await sharp(Buffer.from(svg), { density: 96 }).resize({ width: 1400 }).flatten({ background: lum > 140 ? '#222222' : '#f2f2f2' }).png().toFile(preview)
  return { out, preview, paths: (raw.match(/<path/g) ?? []).length, bytes: Buffer.byteLength(svg) }
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { color: { type: 'string' }, region: { type: 'string' }, out: { type: 'string' }, fill: { type: 'string' }, tolerance: { type: 'string' }, scale: { type: 'string' } },
  })
  if (!positionals[0] || !values.color) {
    console.error('Usage: npm run brand:trace -- <image> --color <#hex> [--region x,y,w,h] [--out public/brand/logo.svg] [--fill <#hex>]')
    process.exit(1)
  }
  try {
    const r = await trace(positionals[0], {
      color: values.color,
      region: parseRegion(values.region),
      out: values.out,
      fill: values.fill,
      tolerance: values.tolerance ? Number(values.tolerance) : undefined,
      scale: values.scale ? Number(values.scale) : undefined,
    })
    console.log(`SVG: ${r.out} (${Math.round(r.bytes / 1024)} kB)\nPreview to compare with the original: ${r.preview}`)
  } catch (e) {
    console.error(String(e?.message ?? e))
    process.exitCode = 1
  }
}

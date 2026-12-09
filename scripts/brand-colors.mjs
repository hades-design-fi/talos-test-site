/**
 * Measures the colours of a logo or brand image (npm run brand:colors) – Prompt.md §4 "Brand kit":
 * measure the logo colours, never estimate them by eye.
 *
 *   npm run brand:colors -- <image> [--region x,y,width,height] [--top 6]
 *
 * Prints the dominant colours as exact hex values (the mean of every pixel in each colour group)
 * with their share of the image. Transparent pixels are ignored. Use the original vector file's
 * colours when one exists; this tool is for raster logos, photos of signs, vehicles and print.
 * Anti-aliased edges and JPEG noise can form a smaller group next to the real colour (e.g. a lighter
 * yellow at letter edges): the larger, more saturated group of a pair is the true ink colour.
 */
import { parseArgs } from 'node:util'
import sharp from 'sharp'
import { isMain } from './lib/is-main.mjs'

export const hex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * Dominant colours of raw pixel data: 32-level buckets → the most common distinct buckets as seeds →
 * every pixel joins its nearest seed (within `radius`) → exact mean per group.
 */
export function dominantColors(data, channels, { top = 6, separation = 48, radius = 60 } = {}) {
  const buckets = new Map()
  let total = 0
  for (let i = 0; i < data.length; i += channels) {
    if (channels === 4 && data[i + 3] < 128) continue
    const key = (data[i] >> 3) * 1024 + (data[i + 1] >> 3) * 32 + (data[i + 2] >> 3)
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
    total++
  }
  const seeds = []
  for (const [key] of [...buckets].sort((a, b) => b[1] - a[1])) {
    const c = [((key >> 10) & 31) * 8 + 4, ((key >> 5) & 31) * 8 + 4, (key & 31) * 8 + 4]
    if (seeds.every((s) => dist(s, c) >= separation)) seeds.push(c)
    if (seeds.length === top) break
  }
  const sums = seeds.map(() => [0, 0, 0, 0])
  for (let i = 0; i < data.length; i += channels) {
    if (channels === 4 && data[i + 3] < 128) continue
    const px = [data[i], data[i + 1], data[i + 2]]
    let best = -1
    let bestD = radius
    for (const [j, s] of seeds.entries()) {
      const d = dist(px, s)
      if (d < bestD) [best, bestD] = [j, d]
    }
    if (best < 0) continue
    const t = sums[best]
    t[0] += px[0]
    t[1] += px[1]
    t[2] += px[2]
    t[3]++
  }
  return sums
    .filter((t) => t[3] > 0)
    .map((t) => ({ hex: hex([t[0] / t[3], t[1] / t[3], t[2] / t[3]]), share: t[3] / total }))
    .sort((a, b) => b.share - a.share)
}

export async function measure(file, { region, top } = {}) {
  let img = sharp(file).ensureAlpha()
  if (region) img = img.extract(region)
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true })
  return dominantColors(data, info.channels, { top })
}

export const parseRegion = (s) => {
  if (!s) return undefined
  const [left, top, width, height] = s.split(',').map(Number)
  if ([left, top, width, height].some((n) => !Number.isFinite(n) || n < 0) || !width || !height) throw new Error('--region must be x,y,width,height')
  return { left, top, width, height }
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { region: { type: 'string' }, top: { type: 'string' } } })
  if (!positionals[0]) {
    console.error('Usage: npm run brand:colors -- <image> [--region x,y,width,height] [--top 6]')
    process.exit(1)
  }
  const colors = await measure(positionals[0], { region: parseRegion(values.region), top: values.top ? Number(values.top) : 6 })
  console.log(`Dominant colours of ${positionals[0]}${values.region ? ` (region ${values.region})` : ''}:`)
  for (const c of colors) console.log(`  ${c.hex}  ${(c.share * 100).toFixed(1).padStart(5)} %`)
  console.log('Record the logo colours and the file they were measured from in docs/PROJECT_STATUS.md → Brand kit.')
}

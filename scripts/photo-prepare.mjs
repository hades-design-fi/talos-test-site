/**
 * Licence plates and personal data out of company photos (Prompt.md §2, §8).
 *
 *   npm run photos:grid -- <photo> [<photo> …]   previews with a pixel grid, to read plate coordinates
 *   npm run photos:prepare                       copies + blurs the photos listed in photos.config.mjs
 *
 * Previews go to a temporary folder outside the project. Check the prepared photos visually: every
 * plate must be unreadable. Then list them in images.config.mjs and docs/ASSET_PROVENANCE.md.
 */
import { mkdirSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { isMain } from './lib/is-main.mjs'

/** Region [x0, y0, x1, y1] clamped to the image; null when nothing is left. */
export function clampRegion([x0, y0, x1, y1], width, height) {
  const left = Math.max(0, Math.min(x0, x1))
  const top = Math.max(0, Math.min(y0, y1))
  const right = Math.min(width, Math.max(x0, x1))
  const bottom = Math.min(height, Math.max(y0, y1))
  return right - left > 0 && bottom - top > 0 ? { left, top, width: right - left, height: bottom - top } : null
}

/** Blur strong enough to make text unreadable, scaled to the region. */
export const blurSigma = (r) => Math.max(12, Math.min(r.width, r.height) / 3)

export async function blurRegions(input, regions) {
  const meta = await sharp(input).metadata()
  const layers = []
  for (const region of regions) {
    const r = clampRegion(region, meta.width, meta.height)
    if (!r) throw new Error(`Region ${region.join(',')} is outside ${meta.width}×${meta.height}`)
    layers.push({ input: await sharp(input).extract(r).blur(blurSigma(r)).toBuffer(), left: r.left, top: r.top })
  }
  return sharp(input).composite(layers)
}

export async function gridPreview(input, out, width = 900) {
  const meta = await sharp(input).metadata()
  const w = Math.min(width, meta.width)
  const h = Math.round((meta.height * w) / meta.width)
  const k = meta.width / w
  const step = meta.width > 1200 ? 100 : 50
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
  for (let X = 0; X < meta.width; X += step) {
    svg += `<line x1="${X / k}" y1="0" x2="${X / k}" y2="${h}" stroke="#0ff" stroke-opacity="${X % (step * 2) ? 0.25 : 0.5}"/>`
    if (X % (step * 2) === 0) svg += `<text x="${X / k + 2}" y="12" font-family="Arial" font-size="11" fill="#ff0" stroke="#000" stroke-width="0.4">${X}</text>`
  }
  for (let Y = 0; Y < meta.height; Y += step) {
    svg += `<line x1="0" y1="${Y / k}" x2="${w}" y2="${Y / k}" stroke="#0ff" stroke-opacity="${Y % (step * 2) ? 0.25 : 0.5}"/>`
    if (Y % (step * 2) === 0) svg += `<text x="2" y="${Y / k + 12}" font-family="Arial" font-size="11" fill="#ff0" stroke="#000" stroke-width="0.4">${Y}</text>`
  }
  await sharp(input).resize(w, h, { fit: 'fill' }).composite([{ input: Buffer.from(svg + '</svg>') }]).jpeg({ quality: 80 }).toFile(out)
  return { out, width: meta.width, height: meta.height }
}

if (isMain(import.meta.url)) {
  const [cmd, ...files] = process.argv.slice(2)
  if (cmd === 'grid') {
    if (!files.length) {
      console.error('Usage: npm run photos:grid -- <photo> [<photo> …]')
      process.exit(1)
    }
    const dir = path.join(os.tmpdir(), 'hades-photo-grid')
    mkdirSync(dir, { recursive: true })
    for (const f of files) {
      const r = await gridPreview(f, path.join(dir, `${path.basename(f, path.extname(f))}-grid.jpg`))
      console.log(`${r.out}  (source ${r.width}×${r.height} px)`)
    }
  } else {
    const config = (await import(pathToFileURL(path.resolve('photos.config.mjs')).href)).default
    if (!config.photos.length) console.log('photos.config.mjs lists no photos.')
    for (const p of config.photos) {
      const src = path.join(config.from, p.from)
      const dest = path.join(config.to, p.to)
      mkdirSync(path.dirname(dest), { recursive: true })
      const img = await blurRegions(src, p.blur ?? [])
      await img.jpeg({ quality: 92, mozjpeg: true }).toFile(dest)
      console.log(`${dest}${p.blur?.length ? `  (${p.blur.length} region(s) blurred)` : ''}`)
    }
    if (config.photos.length) console.log('Inspect the results: every plate and personal detail must be unreadable.')
  }
}

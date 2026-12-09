/**
 * Builds responsive images from images.config.mjs (npm run images):
 * WebP at each requested width (never upscaled), one progressive JPEG fallback, and a manifest
 * with intrinsic sizes used by <ResponsiveImage> for width/height (no layout shift).
 * Source files stay in source-assets/ (large stock originals are git-ignored).
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { isMain } from './lib/is-main.mjs'

export async function processImages({ images = {}, outDir = 'public/images', manifest = 'src/data/images.generated.json', quality = 80 } = {}) {
  await mkdir(outDir, { recursive: true })
  const result = {}
  for (const [name, cfg] of Object.entries(images)) {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Image name "${name}" must be lowercase a–z, 0–9 and "-"`)
    let img = sharp(cfg.file).rotate()
    if (cfg.crop) {
      const [left, top, width, height] = cfg.crop
      img = img.extract({ left, top, width, height })
    }
    const source = await img.toBuffer()
    const meta = await sharp(source).metadata()
    const widths = [...new Set((cfg.widths ?? [480, 960, 1440]).map((w) => Math.min(w, meta.width)))].sort((a, b) => a - b)
    for (const w of widths) {
      await sharp(source).resize({ width: w }).webp({ quality: cfg.quality ?? quality, effort: 5 }).toFile(path.join(outDir, `${name}-${w}.webp`))
    }
    const fallback = widths.find((w) => w >= 800) ?? widths.at(-1)
    await sharp(source).resize({ width: fallback }).jpeg({ quality: 82, mozjpeg: true, progressive: true }).toFile(path.join(outDir, `${name}-${fallback}.jpg`))
    const top = widths.at(-1)
    result[name] = { width: top, height: Math.round((top * meta.height) / meta.width), widths, fallback }
  }
  await mkdir(path.dirname(manifest), { recursive: true })
  await writeFile(manifest, `${JSON.stringify(result, null, 2)}\n`)
  return result
}

if (isMain(import.meta.url)) {
  const config = (await import(pathToFileURL(path.resolve('images.config.mjs')).href)).default
  const result = await processImages(config)
  const count = Object.keys(result).length
  console.log(count ? `Processed ${count} image(s) → ${config.outDir}` : 'No images configured in images.config.mjs (manifest reset).')
}

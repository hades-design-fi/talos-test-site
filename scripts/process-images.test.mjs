import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { afterAll, expect, it } from 'vitest'
import { processImages } from './process-images.mjs'

// sharp caches open files; on Windows that would block deleting the temp directory.
sharp.cache(false)
const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-images-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))

it('creates WebP widths (never upscaled), one JPEG fallback and an intrinsic-size manifest', async () => {
  // A synthetic gradient – no photographs are needed to test the pipeline.
  const source = path.join(tmp, 'source.png')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g"><stop offset="0" stop-color="#ddd"/><stop offset="1" stop-color="#555"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/></svg>`
  await sharp(Buffer.from(svg)).png().toFile(source)

  const outDir = path.join(tmp, 'out')
  const manifest = path.join(tmp, 'manifest.json')
  const result = await processImages({ images: { testi: { file: source, widths: [480, 960, 2400] } }, outDir, manifest })

  expect(result.testi).toEqual({ width: 1200, height: 800, widths: [480, 960, 1200], fallback: 960 })
  for (const file of ['testi-480.webp', 'testi-960.webp', 'testi-1200.webp', 'testi-960.jpg']) expect(existsSync(path.join(outDir, file)), file).toBe(true)
  expect((await sharp(path.join(outDir, 'testi-480.webp')).metadata()).width).toBe(480)
  expect(JSON.parse(readFileSync(manifest, 'utf8'))).toEqual(result)
  await expect(processImages({ images: { 'Bad Name': { file: source } }, outDir, manifest })).rejects.toThrow(/lowercase/)
})

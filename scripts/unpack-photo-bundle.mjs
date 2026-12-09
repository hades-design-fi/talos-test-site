/**
 * Unpacks photo bundles saved by scripts/browser/facebook-photo-collector.js (npm run photos:unpack).
 *
 *   npm run photos:unpack -- <bundle> [<bundle> …] [--out source-assets/facebook-raw] [--prefix fb]
 *
 * Writes each photo as <prefix>-001.jpg, <prefix>-002.jpg … into --out and records its source
 * (image URL, Facebook photo page, alt text, size, SHA-256) in photos.json there. Photos already
 * unpacked (same SHA-256) are skipped, so bundles can be unpacked again or overlap safely.
 * Existing files are never overwritten.
 *
 * The default folder is git-ignored: raw photos may show licence plates or other personal data.
 * Copy the photos you use to source-assets/original/ only after blurring them.
 */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { isMain } from './lib/is-main.mjs'

export const FORMAT = 'hades-photo-bundle'
export const VERSION = 1
export const MANIFEST = 'photos.json'

/** Splits a bundle into its header and files. Throws on anything malformed or truncated. */
export function parseBundle(buffer) {
  if (buffer.length < 4) throw new Error('Not a photo bundle: shorter than 4 bytes')
  const headerLength = buffer.readUInt32LE(0)
  if (4 + headerLength > buffer.length) throw new Error('Not a photo bundle: header length exceeds the file size')
  let header
  try {
    header = JSON.parse(buffer.subarray(4, 4 + headerLength).toString('utf8'))
  } catch {
    throw new Error('Not a photo bundle: the header is not JSON')
  }
  if (header?.format !== FORMAT) throw new Error(`Not a photo bundle: format is ${JSON.stringify(header?.format)}`)
  if (header.version !== VERSION) throw new Error(`Unsupported bundle version ${header.version} (this script reads ${VERSION})`)
  if (!Array.isArray(header.files)) throw new Error('Bundle header has no files list')

  let offset = 4 + headerLength
  const files = header.files.map((meta, i) => {
    if (!Number.isInteger(meta?.size) || meta.size < 0) throw new Error(`File ${i + 1}: invalid size`)
    if (offset + meta.size > buffer.length) throw new Error(`File ${i + 1}: bundle is truncated`)
    const bytes = buffer.subarray(offset, offset + meta.size)
    offset += meta.size
    return { meta, bytes }
  })
  if (offset !== buffer.length) throw new Error(`Bundle has ${buffer.length - offset} unexpected trailing bytes`)
  return { header, files }
}

const TYPE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/heic': 'heic' }

/** File extension from the image's own bytes; the MIME type is only the fallback. */
export function detectExtension(bytes, type = '') {
  const ascii = (start, end) => bytes.subarray(start, end).toString('latin1')
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'png'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  if (ascii(0, 4) === 'GIF8') return 'gif'
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12)
    if (brand === 'avif' || brand === 'avis') return 'avif'
    if (/^hei[cs]|^mif1/.test(brand)) return 'heic'
  }
  return TYPE_EXTENSIONS[type.split(';')[0].trim().toLowerCase()] ?? 'bin'
}

async function readManifest(file) {
  if (!existsSync(file)) return []
  const data = JSON.parse(await readFile(file, 'utf8'))
  if (!Array.isArray(data)) throw new Error(`${file} is not a list`)
  return data
}

export async function unpackBundles(bundlePaths, { outDir = 'source-assets/facebook-raw', prefix = 'fb' } = {}) {
  if (!/^[a-z0-9-]+$/.test(prefix)) throw new Error(`Prefix "${prefix}" must be lowercase a–z, 0–9 and "-"`)
  if (!bundlePaths.length) throw new Error('Give at least one bundle file')
  // Parse everything first, so a bad bundle stops the run before anything is written.
  const bundles = []
  for (const file of bundlePaths) {
    try {
      bundles.push({ file, ...parseBundle(await readFile(file)) })
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error })
    }
  }

  await mkdir(outDir, { recursive: true })
  const manifestFile = path.join(outDir, MANIFEST)
  const manifest = await readManifest(manifestFile)
  const known = new Set(manifest.map((entry) => entry.sha256))
  const saved = []
  let duplicates = 0
  let index = manifest.length

  for (const bundle of bundles) {
    for (const { meta, bytes } of bundle.files) {
      const sha256 = createHash('sha256').update(bytes).digest('hex')
      if (known.has(sha256)) {
        duplicates++
        continue
      }
      known.add(sha256)
      const ext = detectExtension(bytes, meta.type)
      let name
      do name = `${prefix}-${String(++index).padStart(3, '0')}.${ext}`
      while (existsSync(path.join(outDir, name)))
      await writeFile(path.join(outDir, name), bytes, { flag: 'wx' })
      const entry = {
        file: name,
        sha256,
        bytes: bytes.length,
        width: meta.width ?? null,
        height: meta.height ?? null,
        type: meta.type ?? null,
        url: meta.url ?? null,
        page: meta.page ?? null,
        alt: meta.alt ?? '',
        bundle: path.basename(bundle.file),
        bundleCreated: bundle.header.created ?? null,
      }
      manifest.push(entry)
      saved.push(entry)
    }
  }

  await writeFile(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`)
  return { saved, duplicates, outDir, manifest: manifestFile }
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: 'string', default: 'source-assets/facebook-raw' }, prefix: { type: 'string', default: 'fb' } },
  })
  try {
    const result = await unpackBundles(positionals, { outDir: values.out, prefix: values.prefix })
    console.log(`Saved ${result.saved.length} photo(s) to ${result.outDir}, skipped ${result.duplicates} already unpacked. Sources: ${result.manifest}`)
    for (const entry of result.saved) console.log(`  ${entry.file}  ${entry.width ?? '?'}×${entry.height ?? '?'}  ${entry.alt}`)
    console.log('Blur licence plates and other personal data before copying photos to source-assets/original/.')
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}

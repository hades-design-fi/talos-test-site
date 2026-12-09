import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { afterAll, expect, it } from 'vitest'
import { detectExtension, parseBundle, unpackBundles } from './unpack-photo-bundle.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-photo-bundle-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

// The real in-page collector, so the packing and unpacking sides are tested against each other.
function loadCollector() {
  const sandbox = { Blob, TextEncoder, URL, setTimeout, location: { href: 'https://www.facebook.com/yritys/photos' } }
  sandbox.globalThis = sandbox
  vm.runInNewContext(readFileSync(new URL('./browser/facebook-photo-collector.js', import.meta.url), 'utf8'), sandbox)
  return sandbox.hdPhotoCollector
}

const jpeg = (n) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, n, n, n])
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const photo = (bytes, alt, type = 'image/jpeg') => ({ bytes, type, alt, url: `https://scontent.example/${alt}.jpg`, page: `https://www.facebook.com/photo/?fbid=${alt}`, width: 1600, height: 1200 })

async function bundleFile(name, items) {
  const file = path.join(tmp, name)
  writeFileSync(file, Buffer.from(await loadCollector().pack(items).arrayBuffer()))
  return file
}

it('round-trips the collector bundle: files, names, manifest and duplicate skipping', async () => {
  const first = await bundleFile('a.fbbundle', [photo(jpeg(1), 'auto'), photo(png, 'logo', 'image/png')])
  const second = await bundleFile('b.fbbundle', [photo(jpeg(1), 'auto'), photo(jpeg(2), 'hinnasto')])
  const outDir = path.join(tmp, 'out')

  const result = await unpackBundles([first, second], { outDir, prefix: 'yritys' })
  expect(result.saved.map((e) => e.file)).toEqual(['yritys-001.jpg', 'yritys-002.png', 'yritys-003.jpg'])
  expect(result.duplicates).toBe(1)
  expect(new Uint8Array(readFileSync(path.join(outDir, 'yritys-003.jpg')))).toEqual(jpeg(2))
  const manifest = JSON.parse(readFileSync(path.join(outDir, 'photos.json'), 'utf8'))
  expect(manifest[1]).toMatchObject({ file: 'yritys-002.png', alt: 'logo', page: 'https://www.facebook.com/photo/?fbid=logo', width: 1600, bundle: 'a.fbbundle' })
  expect(manifest[0].sha256).toMatch(/^[0-9a-f]{64}$/)

  // Running again adds nothing; a new photo continues the numbering.
  expect((await unpackBundles([first, second], { outDir, prefix: 'yritys' })).saved).toEqual([])
  const third = await bundleFile('c.fbbundle', [photo(jpeg(3), 'uusi')])
  expect((await unpackBundles([third], { outDir, prefix: 'yritys' })).saved.map((e) => e.file)).toEqual(['yritys-004.jpg'])
})

it('rejects malformed bundles before writing anything', async () => {
  const good = readFileSync(await bundleFile('good.fbbundle', [photo(jpeg(9), 'x')]))
  expect(() => parseBundle(good.subarray(0, good.length - 1))).toThrow(/truncated/)
  expect(() => parseBundle(Buffer.concat([good, Buffer.from([0])]))).toThrow(/trailing/)
  expect(() => parseBundle(Buffer.from([1, 2]))).toThrow(/shorter/)
  const header = Buffer.from(JSON.stringify({ format: 'other', version: 1, files: [] }))
  const length = Buffer.alloc(4)
  length.writeUInt32LE(header.length)
  expect(() => parseBundle(Buffer.concat([length, header]))).toThrow(/format/)

  const bad = path.join(tmp, 'bad.fbbundle')
  writeFileSync(bad, good.subarray(0, 10))
  const outDir = path.join(tmp, 'untouched')
  await expect(unpackBundles([bad], { outDir })).rejects.toThrow(/bad\.fbbundle/)
  expect(existsSync(outDir)).toBe(false)
  await expect(unpackBundles([bad], { outDir, prefix: 'Bad Name' })).rejects.toThrow(/lowercase/)
})

it('detects the image type from its bytes', () => {
  expect(detectExtension(Buffer.from(jpeg(0)), 'image/png')).toBe('jpg')
  expect(detectExtension(Buffer.from(png))).toBe('png')
  expect(detectExtension(Buffer.from('RIFF\0\0\0\0WEBPVP8 ', 'latin1'))).toBe('webp')
  expect(detectExtension(Buffer.from('\0\0\0\x1cftypavif', 'latin1'))).toBe('avif')
  expect(detectExtension(Buffer.from([0, 1, 2, 3]), 'image/webp')).toBe('webp')
  expect(detectExtension(Buffer.from([0, 1, 2, 3]))).toBe('bin')
})

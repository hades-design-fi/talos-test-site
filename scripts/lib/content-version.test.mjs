import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { contentVersion, writeContentVersion } from './content-version.mjs'

const dirs = []
async function project(files) {
  const root = await mkdtemp(path.join(tmpdir(), 'content-version-'))
  dirs.push(root)
  for (const [file, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true })
    await writeFile(path.join(root, file), text)
  }
  return root
}
afterEach(async () => Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))))

describe('contentVersion', () => {
  it('is stable for the same content and changes when a record or image changes', async () => {
    const a = await project({ 'src/content/talos.json': '{}', 'public/media/talos/x.webp': 'img' })
    const b = await project({ 'public/media/talos/x.webp': 'img', 'src/content/talos.json': '{}' })
    const c = await project({ 'src/content/talos.json': '{"a":1}', 'public/media/talos/x.webp': 'img' })
    expect(await contentVersion(a)).toBe(await contentVersion(b))
    expect(await contentVersion(a)).not.toBe(await contentVersion(c))
  })
  it('works without a media folder and writes dist/content-version.txt', async () => {
    const root = await project({ 'src/content/talos.json': '{}', 'dist/index.html': '' })
    const version = await writeContentVersion(root, path.join(root, 'dist'))
    expect(version).toMatch(/^[0-9a-f]{64}$/)
    expect((await readFile(path.join(root, 'dist/content-version.txt'), 'utf8')).trim()).toBe(version)
  })
})

/**
 * Content version (docs/TALOS.md): a SHA-256 over every file in src/content/ and public/media/talos/,
 * written to dist/content-version.txt. TALOS compares it after a deploy to confirm that the live site
 * serves the content it merged. Sorted, path-prefixed input keeps the hash stable across machines.
 */
import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

async function filesUnder(dir) {
  let entries
  try {
    entries = await readdir(dir, { recursive: true, withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  return entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name))
}

/** Hash of the content directories under `root`. */
export async function contentVersion(root, dirs = ['src/content', 'public/media/talos']) {
  const hash = createHash('sha256')
  const files = (await Promise.all(dirs.map((d) => filesUnder(path.join(root, d))))).flat()
  const relative = files.map((f) => path.relative(root, f).split(path.sep).join('/')).sort()
  for (const file of relative) {
    hash.update(`${file}\n`)
    hash.update(await readFile(path.join(root, file)))
    hash.update('\n')
  }
  return hash.digest('hex')
}

export async function writeContentVersion(root, outDir) {
  const version = await contentVersion(root)
  await writeFile(path.join(outDir, 'content-version.txt'), `${version}\n`)
  return version
}

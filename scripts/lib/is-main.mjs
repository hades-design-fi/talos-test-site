import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** True when the module was started directly with `node <file>` (not imported, e.g. by tests). */
export function isMain(importMetaUrl) {
  if (!process.argv[1]) return false
  const a = path.resolve(process.argv[1])
  const b = fileURLToPath(importMetaUrl)
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b
}

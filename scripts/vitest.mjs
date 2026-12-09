/**
 * Starts Vitest from a working directory with an upper-case drive letter.
 *
 * On Windows, a lower-case drive letter in the cwd (c:\…, the default of VS Code terminals) makes
 * Node load two copies of the Vitest runner, and every suite fails with
 * "Cannot read properties of undefined (reading 'config')". Normalising inside vitest.config.ts is
 * too late, so `npm test` goes through this launcher. Other platforms are unaffected.
 */
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const cwd = process.platform === 'win32' && /^[a-z]:/.test(process.cwd()) ? process.cwd()[0].toUpperCase() + process.cwd().slice(1) : process.cwd()
const pkgFile = createRequire(path.join(cwd, 'package.json')).resolve('vitest/package.json')
const bin = JSON.parse(readFileSync(pkgFile, 'utf8')).bin
const entry = path.join(path.dirname(pkgFile), typeof bin === 'string' ? bin : bin.vitest)
const result = spawnSync(process.execPath, [entry, ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(result.status ?? 1)

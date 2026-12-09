/**
 * Production build: client bundle → SSR bundle → prerendered HTML for every route.
 *
 *   npm run build            (type check + this script)
 *
 * Environment (all optional, see .env.example): SITE_MODE, SITE_URL, BASE_PATH, OUT_DIR and the
 * production-only FORM_ENDPOINT, TURNSTILE_SITE_KEY, ANALYTICS_ID.
 *
 * The SSR bundle is built with the same Vite config as the client, so the prerendered HTML uses
 * exactly the mode, URL and constants of the client bundle it hydrates into.
 */
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import { writeContentVersion } from './lib/content-version.mjs'
import { prerender } from './prerender.mjs'

// Lower-case drive letters (c:\) make Windows tooling load two copies of React.
if (process.platform === 'win32' && /^[a-z]:/.test(process.cwd())) {
  process.chdir(process.cwd()[0].toUpperCase() + process.cwd().slice(1))
}

const root = process.cwd()
const configFile = path.join(root, 'vite.config.ts')
const outDir = path.resolve(root, process.env.OUT_DIR?.trim() || 'dist')
const ssrDir = path.join(root, '.ssr', path.basename(outDir))

const started = Date.now()
await build({ root, configFile, logLevel: 'warn' })
await build({
  root,
  configFile,
  logLevel: 'warn',
  build: { ssr: 'src/entry-server.tsx', outDir: ssrDir, emptyOutDir: true, copyPublicDir: false, minify: false },
})

try {
  const entry = await import(pathToFileURL(path.join(ssrDir, 'entry-server.js')).href)
  await prerender({ entry, distDir: outDir })
} finally {
  await rm(ssrDir, { recursive: true, force: true })
}
await writeContentVersion(root, outDir)
console.log(`Build finished in ${((Date.now() - started) / 1000).toFixed(1)} s → ${path.relative(root, outDir) || '.'}`)

/**
 * Static server that behaves like GitHub Pages, for `npm run preview` and the Playwright suite:
 *  - serves the build under its base path (e.g. /my-repo/), "/" redirects there
 *  - /route → route.html, /route/ → route/index.html, a directory without slash → 301 to slash
 *  - unknown paths → 404.html with HTTP 404
 *  - gzip for text responses
 *
 *   node scripts/serve-dist.mjs [--dir dist] [--port 4351] [--base /repo/]
 * Defaults come from site.config.ts / environment (OUT_DIR, SITE_URL, BASE_PATH, SERVE_PORT).
 */
import fs from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { DEFAULT_PORT, normalizeBase, resolveBuild } from '../src/config/build.ts'

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > -1 ? process.argv[i + 1] : undefined
}

try {
  process.loadEnvFile('.env')
} catch {
  /* no .env file */
}
const resolved = resolveBuild(process.env)
const root = path.resolve(arg('dir') ?? resolved.outDir)
try {
  await fs.access(path.join(root, 'index.html'))
} catch {
  console.error(`${root} has no build – run npm run build first.`)
  process.exit(1)
}
const port = Number(arg('port') ?? process.env.SERVE_PORT ?? DEFAULT_PORT)
const base = normalizeBase(arg('base') ?? resolved.basePath).replace(/\/$/, '')

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
}

/**
 * GitHub Pages is case-sensitive; Windows and macOS file systems are not. Check every path segment
 * against the real directory listing so /Palvelut is a 404 locally too.
 */
async function exactCase(p) {
  const rel = path.relative(root, p)
  let dir = root
  for (const segment of rel ? rel.split(path.sep) : []) {
    if (!(await fs.readdir(dir).catch(() => [])).includes(segment)) return false
    dir = path.join(dir, segment)
  }
  return true
}
const isFile = async (p) => ((await fs.stat(p).catch(() => null))?.isFile() ?? false) && exactCase(p)
const isDir = async (p) => ((await fs.stat(p).catch(() => null))?.isDirectory() ?? false) && exactCase(p)

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    let pathname
    try {
      pathname = decodeURIComponent(url.pathname)
    } catch {
      res.writeHead(400)
      return res.end()
    }
    const send = async (status, file) => {
      const type = types[path.extname(file)] ?? 'application/octet-stream'
      let body = await fs.readFile(file)
      const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache' }
      if (/text|javascript|json|xml|svg/.test(type) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
        body = zlib.gzipSync(body)
        headers['Content-Encoding'] = 'gzip'
      }
      res.writeHead(status, headers)
      res.end(body)
    }
    const redirect = (location) => {
      res.writeHead(301, { Location: location + url.search })
      res.end()
    }

    if (base && (pathname === '/' || pathname === base)) return redirect(`${base}/`)
    if (base && !pathname.startsWith(`${base}/`)) return send(404, path.join(root, '404.html'))

    const rel = pathname.slice(base.length) || '/'
    const full = path.join(root, rel)
    if (full !== root && !full.startsWith(root + path.sep)) {
      res.writeHead(403)
      return res.end()
    }

    if (rel.endsWith('/')) {
      if (await isFile(path.join(full, 'index.html'))) return send(200, path.join(full, 'index.html'))
    } else {
      if (await isFile(full)) return send(200, full)
      if (await isFile(`${full}.html`)) return send(200, `${full}.html`)
      if (await isDir(full)) return redirect(`${pathname}/`)
    }
    return send(404, path.join(root, '404.html'))
  })
  .listen(port, '127.0.0.1', () => console.log(`Serving ${path.relative(process.cwd(), root) || '.'} at http://127.0.0.1:${port}${base}/`))

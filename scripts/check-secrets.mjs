/**
 * Secret-exposure scan of the repository files (tracked + untracked, respecting .gitignore) and
 * of the build output. Fails on private keys, provider secrets, tokens, secret-looking
 * assignments, public env variables named like secrets, and committed credential files.
 *
 *   node scripts/check-secrets.mjs [--dir dist]
 *
 * A line can be allow-listed with the comment "check-secrets: allow" (e.g. a restricted, public
 * browser API key that is meant to be in the bundle). Never allow-list real secrets.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { isMain } from './lib/is-main.mjs'

export const PATTERNS = [
  { name: 'private key', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/ },
  { name: 'Stripe secret or restricted key', re: /\b(?:sk|rk)_(?:live|test)_[0-9a-zA-Z]{16,}/ },
  { name: 'webhook signing secret', re: /\bwhsec_[0-9a-zA-Z]{16,}/ },
  { name: 'GitHub token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/ },
  { name: 'Slack token', re: /\bxox[abprs]-[0-9A-Za-z-]{10,}/ },
  { name: 'AWS access key id', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  // Turnstile secrets are about 35 characters; the public site keys (same prefix) are about 24.
  { name: 'Cloudflare Turnstile secret key', re: /\b0x4[A-Za-z0-9_-]{30,}\b/ },
  { name: 'secret-looking assignment', re: /\b[A-Z0-9_]*(?:SECRET|PASSWORD|PASSWD|PRIVATE_KEY|CLIENT_SECRET|ACCESS_TOKEN|API_TOKEN|SERVICE_ROLE)[A-Z0-9_]*\s*[:=]\s*['"]?[A-Za-z0-9/+_\-.]{12,}/ },
  { name: 'public (VITE_) variable named like a secret', re: /\bVITE_[A-Z0-9_]*(?:SECRET|PASSWORD|PRIVATE|SERVICE_ROLE)[A-Z0-9_]*/ },
]

/** JWTs whose payload grants a privileged role (e.g. a Supabase service_role key). */
function privilegedJwt(line) {
  for (const [token] of line.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
      if (payload.role === 'service_role' || payload.role === 'admin') return true
    } catch {
      /* not a JWT */
    }
  }
  return false
}

const FORBIDDEN_FILES = [
  { re: /(^|\/)\.env(\.[^/]*)?$/, except: /(^|\/)\.env\.example$/, name: 'environment file' },
  { re: /(^|\/)\.clasprc\.json$/, name: 'clasp OAuth credentials' },
  { re: /\.(pem|key|p12|pfx)$/i, name: 'key file' },
  { re: /(^|\/)(credentials|service[-_]?account)[^/]*\.json$/i, name: 'credentials file' },
]

const BINARY = /\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|pdf|zip|gz|mp4|webm|mp3)$/i
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.ssr', '.e2e', 'test-results', 'playwright-report', 'coverage'])

export function scanText(text, file) {
  const findings = []
  text.split(/\r?\n/).forEach((line, i) => {
    if (line.includes('check-secrets: allow')) return
    for (const p of PATTERNS) if (p.re.test(line)) findings.push(`${file}:${i + 1}: ${p.name}`)
    if (privilegedJwt(line)) findings.push(`${file}:${i + 1}: privileged JWT (service role)`)
  })
  return findings
}

export function forbiddenFile(file) {
  const f = file.replace(/\\/g, '/')
  const hit = FORBIDDEN_FILES.find((r) => r.re.test(f) && !(r.except && r.except.test(f)))
  return hit ? `${file}: ${hit.name} must never be committed` : null
}

function walk(dir, root = dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return []
    const full = path.join(dir, name)
    return statSync(full).isDirectory() ? walk(full, root) : [path.relative(root, full)]
  })
}

function repoFiles(root) {
  try {
    const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return out.split('\0').filter(Boolean)
  } catch {
    return walk(root)
  }
}

export function scanRepository(root, { dist } = {}) {
  const findings = []
  const self = ['scripts/check-secrets.mjs', 'scripts/check-secrets.test.mjs']
  for (const file of repoFiles(root)) {
    const rel = file.replace(/\\/g, '/')
    const forbidden = forbiddenFile(rel)
    if (forbidden) findings.push(forbidden)
    if (BINARY.test(rel) || self.includes(rel) || !existsSync(path.join(root, file))) continue
    findings.push(...scanText(readFileSync(path.join(root, file), 'utf8'), rel))
  }
  if (dist && existsSync(dist)) {
    for (const file of walk(dist)) {
      if (BINARY.test(file)) continue
      findings.push(...scanText(readFileSync(path.join(dist, file), 'utf8'), `${path.basename(dist)}/${file.replace(/\\/g, '/')}`))
    }
  }
  return findings
}

if (isMain(import.meta.url)) {
  const i = process.argv.indexOf('--dir')
  const root = process.cwd()
  const dist = path.resolve(i > -1 ? process.argv[i + 1] : process.env.OUT_DIR || 'dist')
  const findings = scanRepository(root, { dist })
  for (const f of findings) console.error(`error ${f}`)
  console.log(`check-secrets: ${findings.length ? `${findings.length} finding(s)` : 'no secrets found'} (repository files${existsSync(dist) ? ` + ${path.basename(dist)}/` : ''})`)
  process.exit(findings.length ? 1 : 0)
}

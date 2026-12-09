/**
 * Cloudflare Turnstile widgets through the Cloudflare API – production phase only (a demo never
 * loads Turnstile). One INVISIBLE widget per customer site, named after the repository.
 *
 *   npm run turnstile -- status                       credentials + widgets in the account
 *   npm run turnstile -- show                         this project's widget; compares its domains
 *                                                     with apps-script/Site.js → allowedHostnames
 *   npm run turnstile -- create [--domains a.fi,b.fi] create the invisible widget
 *   npm run turnstile -- domains --set a.fi,b.fi      replace the allowed domains
 *   npm run turnstile -- rotate                       new secret (the old one keeps working for
 *                                                     a grace period, so the live form never breaks)
 *
 * Works for any project, also one not created from the current starter: run it in the project
 * folder (`node C:\VERKKOSIVUT\Starter\scripts\turnstile.mjs show`); it reads that project's
 * site.config.ts and apps-script/Site.js.
 *
 * Credentials (never in any repository): CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as
 * environment variables, or the same KEY=value lines in ~/.hades-design/cloudflare.env. The token
 * needs only the account permission Turnstile → Edit ("Turnstile Sites Write").
 *
 * THE SECRET KEY IS NEVER PRINTED. create and rotate copy it to the clipboard (paste it into the
 * Apps Script Script property TURNSTILE_SECRET); if no clipboard is available it is written to
 * ~/.hades-design/turnstile-<sitekey>.secret.txt – delete that file after pasting.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import vm from 'node:vm'
import { isMain } from './lib/is-main.mjs'

export const API = 'https://api.cloudflare.com/client/v4'
export const FREE_PLAN_WIDGETS = 20
export const MAX_DOMAINS = 10
const CONFIG_DIR = path.join(os.homedir(), '.hades-design')

/** KEY=value lines; # comments and blank lines ignored, optional quotes stripped. */
export function parseEnvFile(text) {
  const out = {}
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m && !line.trim().startsWith('#')) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

export function loadCredentials(env = process.env, file = path.join(CONFIG_DIR, 'cloudflare.env')) {
  const fromFile = existsSync(file) ? parseEnvFile(readFileSync(file, 'utf8')) : {}
  const token = env.CLOUDFLARE_API_TOKEN || fromFile.CLOUDFLARE_API_TOKEN || ''
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || fromFile.CLOUDFLARE_ACCOUNT_ID || ''
  if (!token || !accountId) {
    throw new Error(
      `Cloudflare credentials missing. Set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as user environment variables or in ${file}` +
        ' (token permission: Account → Turnstile → Edit). Never put them in a project folder.',
    )
  }
  return { token, accountId }
}

/** "https://www.yritys.fi/" → "yritys.fi" (a widget domain also covers its subdomains). */
export function domainOf(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '')
}

export function normaliseDomains(list) {
  const domains = [...new Set(list.map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')).filter(Boolean))]
  if (!domains.length) throw new Error('No domains given.')
  if (domains.length > MAX_DOMAINS) throw new Error(`A widget allows at most ${MAX_DOMAINS} domains.`)
  for (const d of domains) if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$|^localhost$/.test(d)) throw new Error(`Not a domain: ${d}`)
  return domains
}

export function createClient({ token, accountId, fetchImpl = fetch }) {
  const base = `${API}/accounts/${encodeURIComponent(accountId)}/challenges/widgets`
  async function call(method, url, body) {
    const res = await fetchImpl(url, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.success) {
      const detail = data?.errors?.map((e) => `${e.code}: ${e.message}`).join('; ') || `HTTP ${res.status}`
      throw new Error(`Cloudflare API ${method} failed – ${detail}`)
    }
    return data
  }
  return {
    async list() {
      const widgets = []
      for (let page = 1; page < 50; page++) {
        const data = await call('GET', `${base}?page=${page}&per_page=50`)
        widgets.push(...data.result)
        const info = data.result_info
        if (!info || page * (info.per_page ?? 50) >= (info.total_count ?? 0)) break
      }
      return widgets
    },
    create: async ({ name, domains }) => (await call('POST', base, { name, domains, mode: 'invisible' })).result,
    update: async (widget, changes) =>
      (await call('PUT', `${base}/${encodeURIComponent(widget.sitekey)}`, { name: widget.name, domains: widget.domains, mode: widget.mode, ...changes })).result,
    rotate: async (widget) => (await call('POST', `${base}/${encodeURIComponent(widget.sitekey)}/rotate_secret`, { invalidate_immediately: false })).result,
  }
}

/** Puts the secret on the clipboard, or in a private file when there is none. Returns where. */
export function stashSecret(secret, sitekey, { platform = process.platform, spawn = spawnSync, dir = CONFIG_DIR } = {}) {
  const tool = { win32: ['clip', []], darwin: ['pbcopy', []], linux: ['xclip', ['-selection', 'clipboard']] }[platform]
  if (tool) {
    const r = spawn(tool[0], tool[1], { input: secret, stdio: ['pipe', 'ignore', 'ignore'] })
    if (r.status === 0 && !r.error) return { where: 'clipboard' }
  }
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, `turnstile-${sitekey}.secret.txt`)
  writeFileSync(file, `${secret}\n`, { mode: 0o600 })
  return { where: 'file', file }
}

function readSiteHostnames(cwd) {
  const file = path.join(cwd, 'apps-script', 'Site.js')
  if (!existsSync(file)) return null
  const context = {}
  vm.createContext(context)
  vm.runInContext(`${readFileSync(file, 'utf8')}\nthis.SITE = SITE`, context)
  return context.SITE?.allowedHostnames ?? null
}

function option(args, name) {
  const i = args.indexOf(name)
  return i === -1 ? undefined : args[i + 1]
}

/**
 * CLI. Returns the exit code; `log` receives every line (tests capture it). The secret only ever
 * goes to stashSecret.
 */
export async function run(argv, { cwd = process.cwd(), env = process.env, fetchImpl = fetch, log = console.log, stash = stashSecret, credentialsFile } = {}) {
  const [command = 'help', ...args] = argv
  if (command === 'help' || command === '--help') {
    log('Usage: npm run turnstile -- status | show | create [--domains a.fi,b.fi] [--name n] | domains --set a.fi,b.fi | rotate')
    return 0
  }
  const { site } = await import(pathToFileURL(path.join(cwd, 'site.config.ts')).href)
  const name = option(args, '--name') ?? site.deployment.repository
  const client = createClient({ ...loadCredentials(env, credentialsFile), fetchImpl })
  const widgets = await client.list()
  const mine = widgets.find((w) => w.name === name) ?? null
  const describe = (w) => `${w.name}  sitekey ${w.sitekey}  mode ${w.mode}  domains ${w.domains.join(', ') || '–'}`

  const compareSiteJs = (w) => {
    const hostnames = readSiteHostnames(cwd)
    if (!hostnames) return
    const missing = w.domains.filter((d) => !hostnames.includes(d))
    const extra = hostnames.filter((h) => h !== 'localhost' && !w.domains.includes(h))
    if (missing.length || extra.length) {
      log(`warn  apps-script/Site.js → allowedHostnames ${JSON.stringify(hostnames)} differs from the widget domains ${JSON.stringify(w.domains)}. Keep them identical, then deploy a new Apps Script version.`)
    } else log('ok    apps-script/Site.js → allowedHostnames matches the widget domains.')
  }
  const handover = (w, stashed) => {
    log(`Site key (public): ${w.sitekey}`)
    log(stashed.where === 'clipboard' ? 'Secret key: copied to the clipboard – it is not shown here.' : `Secret key: written to ${stashed.file} – delete the file after pasting.`)
    log('Next:')
    log('  1. Apps Script → Project Settings → Script properties: TURNSTILE_SECRET = paste the secret.')
    log(`  2. GitHub repository variable: gh variable set TURNSTILE_SITE_KEY --body ${w.sitekey}`)
    log('  3. Make apps-script/Site.js → allowedHostnames equal to the widget domains, deploy a new Apps Script version, send a real test message.')
  }

  switch (command) {
    case 'status': {
      log(`ok    Cloudflare API token works. ${widgets.length}/${FREE_PLAN_WIDGETS} widgets used (free plan limit).`)
      for (const w of widgets) log(`      ${describe(w)}${w.name === name ? '   ← this project' : ''}`)
      return 0
    }
    case 'show': {
      if (!mine) {
        log(`No widget named "${name}". Create it with: npm run turnstile -- create`)
        return 1
      }
      log(describe(mine))
      if (mine.mode !== 'invisible') log(`warn  mode is "${mine.mode}" – the forms expect an invisible widget. Fix: npm run turnstile -- domains --set ${mine.domains.join(',')} --invisible`)
      compareSiteJs(mine)
      return 0
    }
    case 'create': {
      if (mine) {
        log(`A widget named "${name}" already exists (${mine.sitekey}). Use show, domains or rotate.`)
        return 1
      }
      const given = option(args, '--domains')
      if (!given && !site.deployment.productionUrl) {
        log('No domains: set site.config.ts → deployment.productionUrl first, or pass --domains yritys.fi')
        return 1
      }
      const domains = normaliseDomains(given ? given.split(',') : [domainOf(site.deployment.productionUrl)])
      if (widgets.length >= FREE_PLAN_WIDGETS) log(`warn  the account already has ${widgets.length} widgets – the free plan allows ${FREE_PLAN_WIDGETS}.`)
      const created = await client.create({ name, domains })
      log(`Created invisible widget: ${describe(created)}`)
      handover(created, stash(created.secret, created.sitekey))
      return 0
    }
    case 'domains': {
      const set = option(args, '--set')
      if (!mine || !set) {
        log(!mine ? `No widget named "${name}".` : 'Usage: npm run turnstile -- domains --set a.fi,b.fi [--invisible]')
        return 1
      }
      const updated = await client.update(mine, { domains: normaliseDomains(set.split(',')), ...(args.includes('--invisible') ? { mode: 'invisible' } : {}) })
      log(`Updated: ${describe(updated)}`)
      compareSiteJs(updated)
      return 0
    }
    case 'rotate': {
      if (!mine) {
        log(`No widget named "${name}".`)
        return 1
      }
      const rotated = await client.rotate(mine)
      log('New secret created; the old one keeps working for a short grace period.')
      handover({ ...mine, ...rotated, sitekey: mine.sitekey }, stash(rotated.secret, mine.sitekey))
      return 0
    }
    default:
      log(`Unknown command "${command}". Run: npm run turnstile -- help`)
      return 1
  }
}

if (isMain(import.meta.url)) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      console.error(`turnstile: ${error.message}`)
      process.exit(1)
    })
}

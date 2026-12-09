import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createClient, domainOf, loadCredentials, normaliseDomains, parseEnvFile, run, stashSecret } from './turnstile.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-turnstile-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

// Synthetic values only – assembled so no secret-like literal exists in this file.
const SECRET = ['synthetic', 'secret', 'value'].join('-')
const env = { CLOUDFLARE_API_TOKEN: 'fake-tok', CLOUDFLARE_ACCOUNT_ID: 'acc123' }
const noFile = path.join(tmp, 'missing.env')

function project({ productionUrl = 'https://www.testi.fi/', hostnames = ['testi.fi'] } = {}) {
  const dir = mkdtempSync(path.join(tmp, 'p-'))
  writeFileSync(path.join(dir, 'site.config.ts'), `export const site = { deployment: { repository: 'testi-demo', productionUrl: '${productionUrl}' } }\n`)
  mkdirSync(path.join(dir, 'apps-script'))
  writeFileSync(path.join(dir, 'apps-script', 'Site.js'), `var SITE = { allowedHostnames: ${JSON.stringify(hostnames)} }\n`)
  return dir
}

/** Fake Cloudflare API: an in-memory widget list. */
function fakeApi(widgets = []) {
  const calls = []
  const fetchImpl = vi.fn(async (url, init) => {
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ method: init.method, url, body, auth: init.headers.Authorization })
    const ok = (result, extra = {}) => ({ ok: true, status: 200, json: async () => ({ success: true, result, ...extra }) })
    if (init.method === 'GET') return ok(widgets, { result_info: { page: 1, per_page: 50, total_count: widgets.length } })
    if (init.method === 'POST' && url.endsWith('/widgets')) {
      const w = { ...body, sitekey: '0x4AAAAAAAsynthetic', secret: SECRET }
      widgets.push(w)
      return ok(w)
    }
    if (url.endsWith('/rotate_secret')) return ok({ sitekey: '0x4AAAAAAAsynthetic', secret: SECRET })
    if (init.method === 'PUT') return ok({ ...widgets[0], ...body })
    return { ok: false, status: 404, json: async () => ({ success: false, errors: [{ code: 7003, message: 'No route' }] }) }
  })
  return { fetchImpl, calls, widgets }
}

async function cli(argv, opts = {}) {
  const lines = []
  const stash = vi.fn(() => ({ where: 'clipboard' }))
  const code = await run(argv, { env, credentialsFile: noFile, log: (l) => lines.push(l), stash, ...opts })
  return { code, out: lines.join('\n'), stash }
}

describe('turnstile CLI', () => {
  it('creates an invisible widget named after the repository, for the production domain', async () => {
    const api = fakeApi()
    const { code, out, stash } = await cli(['create'], { cwd: project(), fetchImpl: api.fetchImpl })
    expect(code).toBe(0)
    const post = api.calls.find((c) => c.method === 'POST')
    expect(post.url).toBe('https://api.cloudflare.com/client/v4/accounts/acc123/challenges/widgets')
    expect(post.body).toEqual({ name: 'testi-demo', domains: ['testi.fi'], mode: 'invisible' })
    expect(post.auth).toBe('Bearer fake-tok')
    // The secret goes to the clipboard only – never into the output.
    expect(stash).toHaveBeenCalledWith(SECRET, '0x4AAAAAAAsynthetic')
    expect(out).not.toContain(SECRET)
    expect(out).not.toContain('fake-tok')
    expect(out).toContain('gh variable set TURNSTILE_SITE_KEY --body 0x4AAAAAAAsynthetic')
  })

  it('refuses a second widget and a create without domains', async () => {
    const existing = [{ name: 'testi-demo', sitekey: 's', mode: 'invisible', domains: ['testi.fi'] }]
    expect((await cli(['create'], { cwd: project(), fetchImpl: fakeApi(existing).fetchImpl })).code).toBe(1)
    const none = await cli(['create'], { cwd: project({ productionUrl: '' }), fetchImpl: fakeApi().fetchImpl })
    expect(none.code).toBe(1)
    expect(none.out).toMatch(/productionUrl/)
  })

  it('show compares the widget domains with Site.js and flags a non-invisible mode', async () => {
    const widgets = [{ name: 'testi-demo', sitekey: 's', mode: 'managed', domains: ['testi.fi'] }]
    const same = await cli(['show'], { cwd: project(), fetchImpl: fakeApi(widgets).fetchImpl })
    expect(same.out).toMatch(/mode is "managed"/)
    expect(same.out).toMatch(/allowedHostnames matches/)
    const differs = await cli(['show'], { cwd: project({ hostnames: ['localhost'] }), fetchImpl: fakeApi(widgets).fetchImpl })
    expect(differs.out).toMatch(/differs from the widget domains/)
  })

  it('updates domains with a full PUT and rotates with a grace period', async () => {
    const widgets = [{ name: 'testi-demo', sitekey: 's', mode: 'invisible', domains: ['testi.fi'] }]
    const api = fakeApi(widgets)
    expect((await cli(['domains', '--set', 'testi.fi,https://www.uusi.fi/'], { cwd: project(), fetchImpl: api.fetchImpl })).code).toBe(0)
    expect(api.calls.find((c) => c.method === 'PUT').body).toEqual({ name: 'testi-demo', domains: ['testi.fi', 'uusi.fi'], mode: 'invisible' })
    const rotated = await cli(['rotate'], { cwd: project(), fetchImpl: api.fetchImpl })
    expect(api.calls.at(-1).body).toEqual({ invalidate_immediately: false })
    expect(rotated.out).not.toContain(SECRET)
  })

  it('reports API errors without leaking the token', async () => {
    const fetchImpl = async () => ({ ok: false, status: 403, json: async () => ({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] }) })
    const client = createClient({ token: 'fake-tok', accountId: 'a', fetchImpl })
    await expect(client.list()).rejects.toThrow(/10000: Authentication error/)
    await expect(client.list()).rejects.not.toThrow(/fake-tok/)
  })
})

describe('turnstile helpers', () => {
  it('reads credentials from the environment or the private file, never silently without them', () => {
    const file = path.join(tmp, 'cloudflare.env')
    writeFileSync(file, '# Hades Design\nCLOUDFLARE_API_TOKEN="from-file"\nCLOUDFLARE_ACCOUNT_ID=acc\n')
    expect(loadCredentials({}, file)).toEqual({ token: 'from-file', accountId: 'acc' })
    expect(loadCredentials(env, file)).toEqual({ token: 'fake-tok', accountId: 'acc123' })
    expect(() => loadCredentials({}, noFile)).toThrow(/Turnstile → Edit/)
    expect(parseEnvFile('A=1\n#B=2\n')).toEqual({ A: '1' })
  })

  it('normalises domains', () => {
    expect(domainOf('https://www.yritys.fi/')).toBe('yritys.fi')
    expect(normaliseDomains([' https://www.A.fi/x ', 'a.fi', 'b.fi'])).toEqual(['a.fi', 'b.fi'])
    expect(() => normaliseDomains(['ei domain'])).toThrow(/Not a domain/)
    expect(() => normaliseDomains(Array.from({ length: 11 }, (_, i) => `d${i}.fi`))).toThrow(/at most 10/)
  })

  it('falls back to a private file when no clipboard is available', () => {
    const dir = path.join(tmp, 'stash')
    const failing = () => ({ status: 1 })
    const result = stashSecret(SECRET, 'sk', { platform: 'win32', spawn: failing, dir })
    expect(result).toEqual({ where: 'file', file: path.join(dir, 'turnstile-sk.secret.txt') })
    expect(stashSecret(SECRET, 'sk', { platform: 'win32', spawn: () => ({ status: 0 }), dir })).toEqual({ where: 'clipboard' })
  })
})

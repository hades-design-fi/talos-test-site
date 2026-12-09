/**
 * Runs the real Apps Script backend (Site.js + Code.js) in a Node sandbox with stubbed Google
 * services, so the server-side validation, Turnstile checks, spam limits and email output are
 * verified without deploying anything. Generic: payloads and expectations are derived from the
 * project's own Site.js (fields, Turnstile action, allowed hostnames).
 */
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

interface Mail {
  to: string
  replyTo?: string
  subject: string
  body: string
  htmlBody: string
}
interface SiteField {
  key: string
  required?: boolean
  min?: number
  max?: number
  type?: string
  options?: Record<string, string>
}
interface SiteSettings {
  formId: string
  captchaAction: string
  allowedHostnames: string[]
  fields: SiteField[]
}

const source = `${readFileSync('apps-script/Site.js', 'utf8')}\n${readFileSync('apps-script/Code.js', 'utf8')}`

function loadBackend(options: { verify?: Record<string, unknown> | string; props?: Record<string, string> } = {}) {
  const props: Record<string, string> = options.props ?? { TURNSTILE_SECRET: 'synthetic', TO_EMAIL: 'omistaja@example.com' }
  const sent: Mail[] = []
  const cache = new Map<string, string>()
  const context: Record<string, unknown> = {
    console: { error() {}, warn() {}, log() {} },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ setMimeType: () => ({ body: JSON.parse(text) }) }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (key: string) => props[key] ?? null }) },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.get(k) ?? null, put: (k: string, v: string) => cache.set(k, v) }) },
    Utilities: {
      base64EncodeWebSafe: (s: string) => Buffer.from(s).toString('base64url'),
      formatDate: () => '1.1.2026 12:00',
    },
    MailApp: { sendEmail: (mail: Mail) => sent.push(mail) },
    SpreadsheetApp: {},
  }
  vm.createContext(context)
  vm.runInContext(`${source}\nthis.SITE = SITE`, context)
  const SITE = context.SITE as SiteSettings
  const verify = options.verify ?? { success: true, action: SITE.captchaAction, hostname: SITE.allowedHostnames[0] ?? 'localhost' }
  const fetch = vi.fn(() => ({ getContentText: () => (typeof verify === 'string' ? verify : JSON.stringify(verify)), getResponseCode: () => 200 }))
  context.UrlFetchApp = { fetch }
  const call = (name: string, ...args: unknown[]) => (context[name] as (...a: unknown[]) => { body: Record<string, unknown> })(...args).body
  const post = (body: unknown) => call('doPost', { postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } })
  return { context, SITE, call, post, sent, fetch }
}

const { SITE } = loadBackend()
const okVerify = { success: true, action: SITE.captchaAction, hostname: SITE.allowedHostnames[0] ?? 'localhost' }

/** A valid synthetic value for a Site.js field. */
function sample(f: SiteField): string {
  if (f.options) return Object.keys(f.options)[0]
  if (f.type === 'email') return 'testi@example.com'
  if (f.type === 'phone') return '040 123 4567'
  const text = f.type === 'long' ? 'Tämä on synteettinen testiviesti taustapalvelulle.' : 'Testi Henkilö'
  return text.padEnd(f.min ?? 0, '.').slice(0, f.max ?? 500)
}

const valid: Record<string, unknown> = {
  ...Object.fromEntries(SITE.fields.map((f) => [f.key, sample(f)])),
  token: 'synthetic-token',
  website: '',
  elapsed: 5000,
  page: '/yhteys',
  form: SITE.formId,
}
const emailField = SITE.fields.find((f) => f.type === 'email')
const freeText = SITE.fields.find((f) => f.type === 'long') ?? SITE.fields.find((f) => !f.options && !f.type)

describe('Apps Script backend (Code.js)', () => {
  it('answers the health check', () => {
    expect(loadBackend().call('doGet')).toMatchObject({ ok: true })
  })

  it('delivers a valid message with Reply-To the visitor and HTML-escaped content', () => {
    const backend = loadBackend()
    const payload = { ...valid }
    if (freeText) payload[freeText.key] = `${sample(freeText).slice(0, (freeText.max ?? 500) - 40)} <script>x</script> &`
    expect(backend.post(payload)).toEqual({ ok: true })
    expect(backend.sent).toHaveLength(1)
    const mail = backend.sent[0]
    expect(mail.to).toBe('omistaja@example.com')
    if (emailField) expect(mail.replyTo).toBe(valid[emailField.key])
    if (freeText) {
      expect(mail.htmlBody).toContain('&lt;script&gt;')
      expect(mail.htmlBody).not.toContain('<script>')
    }
    // The secret and the token are sent only to Cloudflare's verification endpoint.
    expect(backend.fetch).toHaveBeenCalledWith('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'post',
      payload: { secret: 'synthetic', response: 'synthetic-token' },
      muteHttpExceptions: true,
    })
    // Turnstile has no score: the email shows none.
    expect(mail.body).not.toMatch(/pisteet|score/i)
  })

  it('drops honeypot hits silently (fake success, no mail, no verification)', () => {
    const backend = loadBackend()
    expect(backend.post({ ...valid, website: 'https://spam.example' })).toEqual({ ok: true })
    expect(backend.sent).toHaveLength(0)
    expect(backend.fetch).not.toHaveBeenCalled()
  })

  it('re-validates every field server-side', () => {
    const backend = loadBackend()
    for (const f of SITE.fields) {
      const tooLong = 'x'.repeat((f.max ?? 500) + 1)
      expect(backend.post({ ...valid, [f.key]: tooLong }), `${f.key} too long`).toMatchObject({ ok: false, error: 'validation', details: [f.key] })
      if (f.required) expect(backend.post({ ...valid, [f.key]: '' }), `${f.key} missing`).toMatchObject({ ok: false, error: 'validation' })
    }
    if (emailField) expect(backend.post({ ...valid, [emailField.key]: 'ei-sahkoposti' })).toEqual({ ok: false, error: 'validation', details: [emailField.key] })
    expect(backend.post({ ...valid, token: '' })).toMatchObject({ ok: false, error: 'validation', details: ['token'] })
    expect(backend.sent).toHaveLength(0)
  })

  it('rejects instant submissions and every failed Turnstile verification', () => {
    expect(loadBackend().post({ ...valid, elapsed: 500 })).toEqual({ ok: false, error: 'captcha' })
    expect(loadBackend({ verify: { success: false, 'error-codes': ['invalid-input-response'] } }).post(valid)).toEqual({ ok: false, error: 'captcha' })
    expect(loadBackend({ verify: { success: false, 'error-codes': ['timeout-or-duplicate'] } }).post(valid)).toEqual({ ok: false, error: 'captcha' })
    expect(loadBackend({ verify: { ...okVerify, action: 'another-action' } }).post(valid)).toEqual({ ok: false, error: 'captcha' })
    if (SITE.allowedHostnames.length) {
      expect(loadBackend({ verify: { ...okVerify, hostname: 'evil.example' } }).post(valid)).toEqual({ ok: false, error: 'captcha' })
    }
    expect(loadBackend().post({ ...valid, token: 'x'.repeat(2049) })).toMatchObject({ ok: false, error: 'validation', details: ['token'] })
  })

  it('treats a wrong secret or an unreadable answer as a server fault, not as spam', () => {
    expect(loadBackend({ verify: { success: false, 'error-codes': ['invalid-input-secret'] } }).post(valid)).toEqual({ ok: false, error: 'server' })
    expect(loadBackend({ verify: '<html>502</html>' }).post(valid)).toEqual({ ok: false, error: 'server' })
  })

  it('fails closed when the secret is not configured', () => {
    expect(loadBackend({ props: { TO_EMAIL: 'omistaja@example.com' } }).post(valid)).toEqual({ ok: false, error: 'server' })
  })

  it('rate-limits repeated messages from the same address', () => {
    const backend = loadBackend()
    expect(backend.post(valid)).toEqual({ ok: true })
    expect(backend.post(valid)).toEqual({ ok: false, error: 'rate-limit' })
    expect(backend.sent).toHaveLength(1)
  })

  it('rejects malformed requests', () => {
    expect(loadBackend().post('{not json')).toEqual({ ok: false, error: 'bad-request' })
  })

  it('stores spreadsheet values as text (formula injection guard)', () => {
    const { context } = loadBackend()
    const cell = context.cell as (v: string) => string
    expect(cell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")')
    expect(cell('+358 40 123 4567')).toBe("'+358 40 123 4567")
    expect(cell('Testi')).toBe('Testi')
  })
})

/**
 * Cloudflare Turnstile in INVISIBLE mode, loaded on demand – only in production builds with a
 * configured site key, and only when a visitor starts filling in a form. The visitor sees nothing:
 * no checkbox, no badge, no puzzle. Uses the PUBLIC site key only; the secret key lives in the
 * Apps Script project's Script properties and the token is verified there (Code.js).
 *
 * The widget's mode (invisible) is a setting of the widget itself, made with
 * scripts/turnstile.mjs (Cloudflare API) – this code works with any mode, but only an invisible
 * widget keeps the form free of visible challenges.
 *
 * One hidden widget per page view: rendered with execution "execute", so the challenge runs only
 * when a token is requested (on submit). Tokens are single-use and valid for 300 s, so the widget
 * is reset after every token.
 */
import type { LocaleCode } from '../i18n/locales'

interface TurnstileRenderOptions {
  sitekey: string
  action?: string
  language?: string
  execution?: 'render' | 'execute'
  'response-field'?: boolean
  retry?: 'auto' | 'never'
  'refresh-expired'?: 'auto' | 'manual' | 'never'
  callback?: (token: string) => void
  'error-callback'?: (code: string) => boolean | void
  'expired-callback'?: () => void
  'unsupported-callback'?: () => void
}

export interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | undefined
  execute(container: HTMLElement | string): void
  reset(widgetId?: string): void
  remove(widgetId?: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
    __starterTurnstileLoaded?: () => void
  }
}

export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js'
/** A token that never arrives (blocked iframe, frozen tab) must not hang the form. */
const TOKEN_TIMEOUT_MS = 15000

let loading: Promise<TurnstileApi> | null = null

export function loadTurnstile(siteKey: string): Promise<TurnstileApi> {
  if (!siteKey) return Promise.reject(new Error('missing-site-key'))
  if (loading) return loading
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    if (window.turnstile) {
      resolve(window.turnstile)
      return
    }
    window.__starterTurnstileLoaded = () => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new Error('turnstile-missing'))
    }
    const script = document.createElement('script')
    script.src = `${TURNSTILE_SCRIPT}?render=explicit&onload=__starterTurnstileLoaded`
    script.async = true
    script.defer = true
    script.onerror = () => reject(new Error('turnstile-blocked'))
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    loading = null
    throw error
  })
  return loading
}

interface Pending {
  resolve(token: string): void
  reject(error: Error): void
}

let widget: { id: string; container: HTMLElement; key: string } | null = null
let pending: Pending | null = null

function settle(outcome: { token: string } | { error: Error }) {
  const p = pending
  pending = null
  if (!p) return
  if ('token' in outcome) p.resolve(outcome.token)
  else p.reject(outcome.error)
}

function ensureWidget(api: TurnstileApi, siteKey: string, action: string, locale: LocaleCode) {
  const key = `${siteKey}|${action}|${locale}`
  if (widget?.key === key) return widget
  if (widget) {
    api.remove(widget.id)
    widget.container.remove()
  }
  // Invisible mode draws nothing, but the widget still needs a container in the document.
  const container = document.createElement('div')
  container.setAttribute('data-turnstile', '')
  document.body.appendChild(container)
  const id = api.render(container, {
    sitekey: siteKey,
    action,
    language: locale,
    execution: 'execute',
    'response-field': false,
    retry: 'never',
    'refresh-expired': 'manual',
    callback: (token) => settle({ token }),
    'error-callback': (code) => {
      settle({ error: new Error(`turnstile-error-${code}`) })
      return true // handled: no console error from the widget
    },
    'unsupported-callback': () => settle({ error: new Error('turnstile-unsupported') }),
  })
  if (!id) throw new Error('turnstile-render-failed')
  widget = { id, container, key }
  return widget
}

/** A fresh single-use token right before sending. */
export async function getTurnstileToken(siteKey: string, action: string, locale: LocaleCode): Promise<string> {
  const api = await loadTurnstile(siteKey)
  const w = ensureWidget(api, siteKey, action, locale)
  settle({ error: new Error('turnstile-superseded') })
  api.reset(w.id)
  const token = new Promise<string>((resolve, reject) => {
    pending = { resolve, reject }
  })
  // A token that settles after the timeout must not become an unhandled rejection.
  token.catch(() => undefined)
  api.execute(w.container)
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('turnstile-timeout')), TOKEN_TIMEOUT_MS)
  })
  try {
    return await Promise.race([token, timeout])
  } finally {
    clearTimeout(timer)
    if (pending) settle({ error: new Error('turnstile-timeout') })
  }
}

/** Test hook: forget the loaded script and widget. */
export function resetTurnstileForTests() {
  loading = null
  widget = null
  pending = null
}

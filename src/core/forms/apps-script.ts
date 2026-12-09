/**
 * Google Apps Script transport (production only, loaded on demand).
 *
 * Proven in production on the Hades Design website: POST with Content-Type text/plain and a JSON
 * body is a CORS "simple request", so the browser sends no preflight (which Apps Script cannot
 * answer); Apps Script replies through a redirect with a readable JSON body. mode: "no-cors" is
 * never used – the reply must be read, and ONLY { ok: true } counts as delivered.
 *
 * The Cloudflare Turnstile token (invisible mode) is verified server-side in Code.js with the
 * secret key, which lives only in the Apps Script project's Script properties.
 */
import type { LocaleCode } from '../i18n/locales'
import { strings } from '../i18n/strings'
import { getTurnstileToken, loadTurnstile } from './turnstile'
import type { FormErrorCode, FormTransport, SubmitOutcome } from './types'

const BACKEND_CODES = new Set<FormErrorCode>(['captcha', 'validation', 'rate-limit', 'server', 'bad-request'])

export function errorMessage(code: FormErrorCode, locale: LocaleCode): string {
  switch (code) {
    case 'captcha':
      return strings.formSpam[locale]
    case 'captcha-unavailable':
      return strings.formCaptchaUnavailable[locale]
    case 'validation':
      return strings.formValidationServer[locale]
    case 'rate-limit':
      return strings.formRateLimited[locale]
    case 'timeout':
      return strings.formTimeout[locale]
    case 'not-configured':
      return strings.formNotConfigured[locale]
    default:
      return strings.formGenericError[locale]
  }
}

export interface AppsScriptOptions {
  endpoint: string
  /** Turnstile site key (public). */
  siteKey: string
  /** Turnstile action – Code.js accepts only tokens made for SITE.captchaAction. */
  captchaAction: string
  timeoutMs?: number
  /** Injectable for tests. */
  fetchImpl?: typeof fetch
  getToken?: (siteKey: string, action: string, locale: LocaleCode) => Promise<string>
  preload?: (siteKey: string) => Promise<unknown>
}

export function createAppsScriptTransport(options: AppsScriptOptions): FormTransport {
  const { endpoint, siteKey, captchaAction, timeoutMs = 20000 } = options
  const doFetch = options.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args))
  const getToken = options.getToken ?? getTurnstileToken
  const preload = options.preload ?? loadTurnstile
  const fail = (code: FormErrorCode, locale: LocaleCode): SubmitOutcome => ({ type: 'error', code, message: errorMessage(code, locale) })

  return {
    kind: 'apps-script',
    prepare() {
      preload(siteKey).catch(() => undefined)
    },
    async submit(request) {
      const { locale } = request
      let token: string
      try {
        token = await getToken(siteKey, captchaAction, locale)
      } catch {
        return fail('captcha-unavailable', locale)
      }

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        const response = await doFetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            ...request.values,
            website: request.honeypot,
            elapsed: request.elapsedMs,
            page: request.page,
            form: request.formId,
            token,
          }),
          redirect: 'follow',
          signal: controller.signal,
        })
        const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null
        if (response.ok && data?.ok === true) return { type: 'success', message: strings.formSuccess[locale] }
        const code = data?.error && BACKEND_CODES.has(data.error as FormErrorCode) ? (data.error as FormErrorCode) : 'http'
        return fail(code, locale)
      } catch (error) {
        return fail(error instanceof DOMException && error.name === 'AbortError' ? 'timeout' : 'network', locale)
      } finally {
        clearTimeout(timer)
      }
    },
  }
}

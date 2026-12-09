/**
 * Form delivery, kept separate from the UI. The mode decides first, configuration second:
 *
 *   demo                                   → demo transport: nothing leaves the browser, nothing
 *                                            is stored; the visitor sees "Demoversio – viestiä ei
 *                                            lähetetty." (never a fake confirmation)
 *   production + FORM_ENDPOINT + Turnstile → Google Apps Script (apps-script/), loaded on demand
 *   production without them                → disabled: tells the visitor to call or email instead
 *
 * Selecting production mode alone never activates a real service.
 */
import { strings } from '../i18n/strings'
import type { FormTransport, SubmitRequest } from './types'

/** Dispatched by the demo transport (no data attached) – lets tests count submissions. */
export const DEMO_SUBMIT_EVENT = 'starter:demo-submit'

export const demoTransport: FormTransport = {
  kind: 'demo',
  async submit(request: SubmitRequest) {
    // A short pause so the loading state is visible, like a real submission.
    await new Promise((resolve) => setTimeout(resolve, 600))
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(DEMO_SUBMIT_EVENT, { detail: { form: request.formId } }))
    return { type: 'demo', message: strings.formDemo[request.locale] }
  },
}

export const disabledTransport: FormTransport = {
  kind: 'disabled',
  async submit(request: SubmitRequest) {
    return { type: 'error', code: 'not-configured', message: strings.formNotConfigured[request.locale] }
  },
}

/** Production transport: Apps Script when fully configured, otherwise disabled. */
export function productionTransport(endpoint: string, siteKey: string, captchaAction: string): FormTransport {
  if (!endpoint || !siteKey) return disabledTransport
  // Loaded on demand: demo builds and pages without forms never download this code.
  const load = () => import('./apps-script').then((m) => m.createAppsScriptTransport({ endpoint, siteKey, captchaAction }))
  let transport: Promise<FormTransport> | null = null
  const get = () => (transport ??= load())
  return {
    kind: 'apps-script',
    prepare: (locale) => void get().then((t) => t.prepare?.(locale)),
    submit: (request) => get().then((t) => t.submit(request)),
  }
}

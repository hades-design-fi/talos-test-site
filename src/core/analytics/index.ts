/**
 * Conversion event layer (Master Prompt §15, Zeus §6).
 *
 * track() is safe to call anywhere. It sends NOTHING unless all of these are true:
 *   1. production build                                      (demo never tracks)
 *   2. site.config.ts → integrations.analytics.selected      (Zeus add-on bought)
 *   3. ANALYTICS_ID configured for the production build
 *   4. the visitor has granted consent                       (useConsent / setConsent)
 * Only then is the provider script downloaded. Parameters are sanitised (no personal data).
 */
import { site } from '../runtime'
import { CONSENT_EVENT, getConsent } from './consent'
import { sanitizeParams, type EventParams } from './sanitize'

export type AnalyticsEvent =
  | 'page_view'
  | 'cta_click'
  | 'phone_click'
  | 'email_click'
  | 'form_start'
  | 'form_validation_error'
  | 'form_submit_success'
  | 'booking_link_click'
  | 'directions_click'
  | 'service_interest'
  | 'map_load'
  | 'language_switch'

export interface AnalyticsProvider {
  send(event: AnalyticsEvent, params: EventParams): void
}

export interface AnalyticsGate {
  mode: 'demo' | 'production'
  selected: boolean
  measurementId: string
  consent: 'unknown' | 'granted' | 'denied'
}

/** Pure gate – unit tested for every combination. */
export function analyticsAllowed(g: AnalyticsGate): boolean {
  return g.mode === 'production' && g.selected && Boolean(g.measurementId) && g.consent === 'granted'
}

/** Whether analytics is configured at all for this build (consent aside). */
export const analyticsConfigured = __SITE_MODE__ === 'production' && site.integrations.analytics.selected && Boolean(__ANALYTICS_ID__)

let provider: Promise<AnalyticsProvider> | null = null

function loadProvider(): Promise<AnalyticsProvider> {
  return (provider ??= import('./ga4').then((m) => m.createGa4(__ANALYTICS_ID__)))
}

export function track(event: AnalyticsEvent, params: EventParams = {}) {
  const clean = sanitizeParams(params)
  if (import.meta.env.DEV) console.debug('[track]', event, clean)
  if (!analyticsConfigured) return
  if (!analyticsAllowed({ mode: __SITE_MODE__, selected: site.integrations.analytics.selected, measurementId: __ANALYTICS_ID__, consent: getConsent() })) return
  void loadProvider().then((p) => p.send(event, clean))
}

/** Call once on startup: sends the current page view as soon as consent is granted later. */
export function onConsentGranted(callback: () => void) {
  if (!analyticsConfigured || typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    if ((e as CustomEvent).detail === 'granted') callback()
  }
  window.addEventListener(CONSENT_EVENT, handler)
  return () => window.removeEventListener(CONSENT_EVENT, handler)
}

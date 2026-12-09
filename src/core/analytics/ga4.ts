/**
 * Google Analytics 4 provider – downloaded only after consent in a production build with the
 * analytics add-on configured (see ./index.ts). Page views are sent manually on route changes
 * (send_page_view: false) so React Router navigation is never double-counted.
 */
import type { AnalyticsEvent, AnalyticsProvider } from './index'
import type { EventParams } from './sanitize'

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

export function createGa4(measurementId: string): AnalyticsProvider {
  window.dataLayer = window.dataLayer ?? []
  window.gtag = function gtag() {
    // gtag.js expects the arguments object itself.
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', measurementId, { send_page_view: false })
  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
  document.head.appendChild(script)
  return {
    send(event: AnalyticsEvent, params: EventParams) {
      window.gtag?.('event', event, params)
    },
  }
}

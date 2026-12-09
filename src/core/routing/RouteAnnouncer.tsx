import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { site } from '../runtime'
import { useCurrentRoute } from './hooks'
import { fullTitle } from './routes'

/** Id of the main landmark. Use the <Main> component (core/a11y) so this always exists. */
export const MAIN_ID = 'main'

/**
 * Accessible route changes: after client-side navigation to another page, focus moves to <main>
 * (without scrolling) and the new page title is announced to screen readers. Hash-only changes
 * are handled by ScrollManager, which focuses the target section instead.
 */
export function RouteAnnouncer() {
  const { pathname } = useLocation()
  const route = useCurrentRoute()
  const last = useRef(pathname)
  const [message, setMessage] = useState('')
  const title = fullTitle(route, site)

  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    document.getElementById(MAIN_ID)?.focus({ preventScroll: true })
    // A short delay makes screen readers reliably notice the live-region change.
    const id = window.setTimeout(() => setMessage(title), 60)
    return () => window.clearTimeout(id)
  }, [pathname, title])

  return (
    <p className="sr-only" aria-live="polite" aria-atomic="true" data-route-announcer="">
      {message}
    </p>
  )
}

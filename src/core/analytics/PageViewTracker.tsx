import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { onConsentGranted, track } from './index'

/** One page_view per history entry (never double-counted by React Router or StrictMode). */
export function PageViewTracker() {
  const { key, pathname } = useLocation()
  const last = useRef<string | null>(null)

  useEffect(() => {
    if (last.current === key) return
    last.current = key
    track('page_view', { page_path: pathname })
  }, [key, pathname])

  // Consent given later on the same page: count the current page once.
  useEffect(() => onConsentGranted(() => track('page_view', { page_path: window.location.pathname })), [])

  return null
}

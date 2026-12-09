/**
 * Analytics consent state. Nothing is tracked until the visitor actively grants consent; the
 * choice itself is the only thing stored (localStorage), and only after the visitor makes it.
 * The consent UI is designed per project and must not be misleading (no pre-ticked boxes, equal
 * "accept" and "decline" options, a way to change the choice later).
 */
import { useSyncExternalStore } from 'react'

export type Consent = 'unknown' | 'granted' | 'denied'

const KEY = 'analytics-consent'
const EVENT = 'starter:consent-change'

export function getConsent(): Consent {
  try {
    const value = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
    return value === 'granted' || value === 'denied' ? value : 'unknown'
  } catch {
    return 'unknown'
  }
}

export function setConsent(value: Exclude<Consent, 'unknown'>) {
  try {
    localStorage.setItem(KEY, value)
  } catch {
    /* storage blocked: the choice lasts for this page view only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: value }))
}

const subscribe = (onChange: () => void) => {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export function useConsent(): Consent {
  return useSyncExternalStore(subscribe, getConsent, () => 'unknown')
}

export const CONSENT_EVENT = EVENT

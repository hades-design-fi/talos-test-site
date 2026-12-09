import { useSyncExternalStore } from 'react'

const noop = () => () => {}

/** false during prerendering and hydration, true afterwards (avoids hydration mismatches). */
export const useIsClient = () =>
  useSyncExternalStore(
    noop,
    () => true,
    () => false,
  )

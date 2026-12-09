import { useEffect, type ReactNode } from 'react'
import { PageViewTracker } from './analytics/PageViewTracker'
import { RouteAnnouncer } from './routing/RouteAnnouncer'
import { ScrollManager } from './routing/ScrollManager'
import { HeadManager } from './seo/HeadManager'

/**
 * The invisible technical layer of every page: scroll behaviour, head metadata, accessible route
 * announcements and (consented, production-only) page views. No visual output.
 */
export function SiteShell({ children }: { children: ReactNode }) {
  // Hydration/first render committed: disarms the boot failsafe in index.html (tests wait for it).
  useEffect(() => {
    window.__appReady = true
  }, [])
  return (
    <>
      <ScrollManager />
      <HeadManager />
      <PageViewTracker />
      <RouteAnnouncer />
      {children}
    </>
  )
}

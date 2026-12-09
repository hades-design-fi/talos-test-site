import { useEffect, type DependencyList, type RefObject } from 'react'
import { prefersReducedMotion } from './reduced-motion'
import { registerScrollTriggerRefresh } from './registry'

/**
 * GSAP + ScrollTrigger, loaded on demand in a separate chunk so the first paint never waits for
 * animation code. Only modules that call loadGsap/useGsapEffect pull GSAP into the build.
 */
export async function loadGsap() {
  const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
  gsap.registerPlugin(ScrollTrigger)
  registerScrollTriggerRefresh(() => ScrollTrigger.refresh())
  return { gsap, ScrollTrigger }
}

type Gsap = Awaited<ReturnType<typeof loadGsap>>

/**
 * Runs a GSAP setup after mount, inside a gsap.context that is reverted on unmount or when deps
 * change. Skipped entirely when the visitor prefers reduced motion – design the static state as
 * the finished, fully readable state. Content must never depend on the animation running.
 */
export function useGsapEffect(setup: (lib: Gsap) => void, deps: DependencyList, scope?: RefObject<Element | null>) {
  useEffect(() => {
    if (prefersReducedMotion()) return
    let ctx: { revert(): void } | null = null
    let cancelled = false
    loadGsap().then((lib) => {
      if (cancelled) return
      ctx = lib.gsap.context(() => setup(lib), scope?.current ?? undefined)
    })
    return () => {
      cancelled = true
      ctx?.revert()
    }
    // The caller owns the dependency list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

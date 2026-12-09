/**
 * Tiny bridge between the router and GSAP that does not import GSAP itself, so projects that never
 * animate with GSAP ship no animation code at all.
 */
let refresh: (() => void) | null = null

export function registerScrollTriggerRefresh(fn: () => void) {
  refresh = fn
}

/** Recalculate ScrollTrigger positions after navigation (no-op until GSAP has been loaded). */
export function refreshScrollTriggers() {
  if (refresh) requestAnimationFrame(() => refresh?.())
}

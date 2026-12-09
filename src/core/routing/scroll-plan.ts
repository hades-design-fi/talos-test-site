/**
 * The scroll decision for one client-side navigation (used by ScrollManager). Pure – no DOM, no
 * React – so the Master Prompt §9 rules are unit-tested in Node (scroll-plan.test.ts).
 */
export interface ScrollPlanInput {
  /** The pathname did not change: logo / "Etusivu" on the home page, in-page #section links. */
  samePage: boolean
  /** Browser back/forward (navigation type POP). */
  pop: boolean
  /** The URL has a #hash that matches an element on the page. */
  hasTarget: boolean
  /** Smooth scrolling allowed (the visitor does not prefer reduced motion). */
  smooth: boolean
}

export interface ScrollPlan {
  /** restore = saved position of the history entry, target = the #section, top = page top. */
  scroll: 'restore' | 'target' | 'top'
  /** Smooth only within the same page; a new page always opens instantly (no visible scrolling). */
  behavior: 'smooth' | 'instant'
  /**
   * Recalculate ScrollTrigger positions – only after a page change, when the layout is new.
   * ScrollTrigger.refresh() saves and restores the scroll position, so calling it during a smooth
   * same-page scroll would cancel that scroll mid-way (the logo on the home page would not return
   * to the top).
   */
  refreshScrollTriggers: boolean
}

export function planScroll({ samePage, pop, hasTarget, smooth }: ScrollPlanInput): ScrollPlan {
  return {
    scroll: pop ? 'restore' : hasTarget ? 'target' : 'top',
    behavior: !pop && samePage && smooth ? 'smooth' : 'instant',
    refreshScrollTriggers: !samePage,
  }
}

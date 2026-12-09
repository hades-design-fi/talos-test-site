import { describe, expect, it } from 'vitest'
import { planScroll } from './scroll-plan'

const nav = (o: Partial<Parameters<typeof planScroll>[0]> = {}) =>
  planScroll({ samePage: false, pop: false, hasTarget: false, smooth: true, ...o })

describe('planScroll (Master Prompt §9 scroll rules)', () => {
  it('a new page opens instantly at the top and refreshes ScrollTrigger', () => {
    expect(nav()).toEqual({ scroll: 'top', behavior: 'instant', refreshScrollTriggers: true })
  })

  it('the home link on the home page scrolls smoothly to the top WITHOUT a ScrollTrigger refresh', () => {
    // Regression (1.1.0): ScrollTrigger.refresh() restored the scroll position and cancelled the
    // smooth scroll, so the logo did nothing on a page with scroll animations.
    expect(nav({ samePage: true })).toEqual({ scroll: 'top', behavior: 'smooth', refreshScrollTriggers: false })
  })

  it('an in-page #section link scrolls smoothly to the section without a refresh', () => {
    expect(nav({ samePage: true, hasTarget: true })).toEqual({ scroll: 'target', behavior: 'smooth', refreshScrollTriggers: false })
  })

  it('a #section on another page is reached instantly and refreshes ScrollTrigger', () => {
    expect(nav({ hasTarget: true })).toEqual({ scroll: 'target', behavior: 'instant', refreshScrollTriggers: true })
  })

  it('back/forward restores the saved position instantly; a refresh only when the page changed', () => {
    expect(nav({ pop: true })).toEqual({ scroll: 'restore', behavior: 'instant', refreshScrollTriggers: true })
    expect(nav({ pop: true, samePage: true, hasTarget: true })).toEqual({ scroll: 'restore', behavior: 'instant', refreshScrollTriggers: false })
  })

  it('reduced motion never scrolls smoothly', () => {
    expect(nav({ samePage: true, smooth: false }).behavior).toBe('instant')
    expect(nav({ samePage: true, hasTarget: true, smooth: false }).behavior).toBe('instant')
  })

  it('no same-page navigation ever refreshes ScrollTrigger', () => {
    for (const pop of [false, true])
      for (const hasTarget of [false, true])
        for (const smooth of [false, true]) expect(planScroll({ samePage: true, pop, hasTarget, smooth }).refreshScrollTriggers).toBe(false)
  })
})

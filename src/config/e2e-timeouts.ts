/**
 * Time limits of browser tests that visit every page of the site (tests/starter/responsive.spec.ts:
 * one test per viewport width, each visiting all pages). Used by Playwright only – never imported by
 * browser code.
 *
 * A fixed limit cannot suit every package: 45 s failed on a 10-page Apollo site, and it leaves a
 * one-page Hermes site waiting far too long for a hang. The limit therefore scales with the number
 * of page visits:
 *
 *   limit = clamp(baseMs + visits × perVisitMs, minMs, maxMs)
 *
 * - perVisitMs is about twice the slowest measured average of one visit (navigation + hydration +
 *   check). Measured 2026-12-01 on a 10-page Apollo site: up to 1.9 s locally (Windows, 8 workers,
 *   the five width tests running in parallel), about 1.2 s against the live site, about 0.2 s in
 *   GitHub Actions. Pages that become systematically slower make the test fail instead of silently
 *   getting more time: the limit depends only on the page count, never on measured durations, so a
 *   slowdown cannot raise its own limit. (This is a time limit, not a performance budget – page
 *   speed is checked under Master Prompt §15 "Performance".)
 * - PAGE_VISIT_LIMIT_MS bounds every single visit, so a page that hangs fails at once – named in
 *   the report – instead of using up the whole budget.
 * - minMs keeps small sites from flaking on a cold browser; maxMs bounds any test (beyond about 70
 *   pages per width, split the pages over several tests).
 */

export interface PageVisitBudget {
  /** Fixed cost of a test: browser context, first (cold) navigation. */
  baseMs: number
  /** Allowance per page visit. */
  perVisitMs: number
  minMs: number
  maxMs: number
}

export const PAGE_VISIT_BUDGET: PageVisitBudget = {
  baseMs: 10_000,
  perVisitMs: 4_000,
  minMs: 30_000,
  maxMs: 300_000,
}

/** Limit of one page visit: navigation and hydration together. */
export const PAGE_VISIT_LIMIT_MS = 15_000

/** Test time limit for a test that makes `visits` page visits. */
export function timeoutForPageVisits(visits: number, budget: PageVisitBudget = PAGE_VISIT_BUDGET): number {
  if (!Number.isInteger(visits) || visits < 0) throw new RangeError(`visits must be a non-negative integer, got ${visits}`)
  return Math.min(budget.maxMs, Math.max(budget.minMs, budget.baseMs + visits * budget.perVisitMs))
}

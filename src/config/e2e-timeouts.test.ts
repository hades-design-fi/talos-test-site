import { describe, expect, it } from 'vitest'
import { PAGE_VISIT_BUDGET, PAGE_VISIT_LIMIT_MS, timeoutForPageVisits, type PageVisitBudget } from './e2e-timeouts'

const { baseMs, perVisitMs, minMs, maxMs } = PAGE_VISIT_BUDGET
const OLD_FIXED_LIMIT = 45_000

describe('timeoutForPageVisits', () => {
  it('gives small Hermes sites the minimum – shorter than the old fixed 45 s', () => {
    expect(timeoutForPageVisits(0)).toBe(minMs)
    expect(timeoutForPageVisits(1)).toBe(minMs) // one-page site
    expect(timeoutForPageVisits(4)).toBe(minMs) // the starter's example pages
    expect(minMs).toBeLessThan(OLD_FIXED_LIMIT)
  })

  it('gives larger multi-page sites more time than the old fixed 45 s', () => {
    // Apollo, 10 pages (Hyttimotors): the case that timed out with 45 s.
    expect(timeoutForPageVisits(10)).toBe(baseMs + 10 * perVisitMs)
    expect(timeoutForPageVisits(10)).toBeGreaterThan(OLD_FIXED_LIMIT)
    // Zeus, 3 languages × 15 pages.
    expect(timeoutForPageVisits(45)).toBe(baseMs + 45 * perVisitMs)
  })

  it('keeps twice the slowest measured duration as headroom (calibration 2026-12-01)', () => {
    // 10-page Apollo site, one width, full parallel run on Windows: 20.3 s.
    expect(timeoutForPageVisits(10)).toBeGreaterThanOrEqual(2 * 20_300)
  })

  it('grows by the per-visit allowance between the minimum and the maximum', () => {
    expect(timeoutForPageVisits(21) - timeoutForPageVisits(20)).toBe(perVisitMs)
    expect(timeoutForPageVisits(41) - timeoutForPageVisits(40)).toBe(perVisitMs)
  })

  it('never exceeds the maximum, so no test can hang for long', () => {
    const lastScaled = Math.floor((maxMs - baseMs) / perVisitMs)
    expect(timeoutForPageVisits(lastScaled)).toBe(baseMs + lastScaled * perVisitMs)
    expect(timeoutForPageVisits(lastScaled + 1)).toBe(maxMs)
    expect(timeoutForPageVisits(100_000)).toBe(maxMs)
    expect(maxMs).toBeLessThanOrEqual(5 * 60_000)
  })

  it('is monotonic and always within the limits', () => {
    let previous = 0
    for (let visits = 0; visits <= 1_000; visits++) {
      const limit = timeoutForPageVisits(visits)
      expect(limit).toBeGreaterThanOrEqual(previous)
      expect(limit).toBeGreaterThanOrEqual(minMs)
      expect(limit).toBeLessThanOrEqual(maxMs)
      expect(Number.isInteger(limit)).toBe(true)
      previous = limit
    }
  })

  it('reports a hanging page through the per-visit limit, not by using up the budget', () => {
    // Even the smallest site has room for one visit to run into PAGE_VISIT_LIMIT_MS, which names
    // the page and width.
    expect(minMs).toBeGreaterThanOrEqual(baseMs + PAGE_VISIT_LIMIT_MS)
    // An allowance at or above the per-visit limit would let every page be slow without failing.
    expect(perVisitMs).toBeLessThan(PAGE_VISIT_LIMIT_MS)
    expect(minMs).toBeLessThan(maxMs)
  })

  it('rejects counts that are not whole non-negative numbers', () => {
    for (const visits of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => timeoutForPageVisits(visits)).toThrow(RangeError)
    }
  })

  it('accepts a project-specific budget', () => {
    const slow: PageVisitBudget = { baseMs: 5_000, perVisitMs: 3_000, minMs: 10_000, maxMs: 60_000 }
    expect(timeoutForPageVisits(1, slow)).toBe(10_000)
    expect(timeoutForPageVisits(10, slow)).toBe(35_000)
    expect(timeoutForPageVisits(100, slow)).toBe(60_000)
  })
})

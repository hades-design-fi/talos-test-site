import { expect, test, type Page } from '@playwright/test'
import { PAGE_VISIT_LIMIT_MS, timeoutForPageVisits } from '../../src/config/e2e-timeouts'
import { pages, ready, url } from './helpers'

/** Representative widths from the Master Prompt (§18). Runs in the desktop project only. */
const WIDTHS = [360, 390, 768, 1024, 1440]

/** Open a page and wait for hydration; both together must finish within PAGE_VISIT_LIMIT_MS. */
async function visit(page: Page, path: string) {
  const deadline = Date.now() + PAGE_VISIT_LIMIT_MS
  await page.goto(url(path), { timeout: PAGE_VISIT_LIMIT_MS })
  await ready(page, Math.max(1, deadline - Date.now()))
}

/**
 * One test per width, each visiting every page: the widths run in parallel, and the time limit
 * scales with the number of pages (src/config/e2e-timeouts.ts) – a one-page Hermes site gets the
 * minimum, a large site more, never more than the maximum. A page that hangs fails at once and is
 * named in the report (one step per page).
 */
test.describe('no horizontal overflow on any page', () => {
  test.describe.configure({ timeout: timeoutForPageVisits(pages.length) })

  for (const width of WIDTHS) {
    test(`${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const problems: string[] = []
      for (const route of pages) {
        await test.step(`${route.path} @ ${width}px`, async () => {
          await visit(page, route.path)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
          if (overflow > 0) problems.push(`${route.path} @ ${width}px overflows by ${overflow}px`)
        })
      }
      expect(problems).toEqual([])
    })
  }
})

test('the viewport meta tag allows zooming', async ({ page }) => {
  await page.goto(url('/'))
  const content = await page.locator('meta[name="viewport"]').getAttribute('content')
  expect(content).toContain('width=device-width')
  expect(content).not.toMatch(/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(\.0)?\b/)
})

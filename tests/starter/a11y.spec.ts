import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { pages, ready, strings, url, localeOf } from './helpers'

/**
 * Automated WCAG 2.2 A/AA checks with axe-core on every page (plus the 404 page). Automated
 * results do not replace the manual review each customer design needs (contrast in all states,
 * reading order, focus visibility over images, motion, zoom 200–400 %).
 */
for (const path of [...pages.map((r) => r.path), '/ei-loydy']) {
  test(`axe: ${path}`, async ({ page }) => {
    await page.goto(url(path))
    await ready(page)
    // Let the signature intro finish first: mid-animation frames (e.g. text fading in) would make the
    // contrast result depend on timing. The intro lasts ≤ 1.5 s; projects clear html.intro with endIntro().
    await page.waitForFunction(() => !document.documentElement.classList.contains('intro'), undefined, { timeout: 2500 }).catch(() => {})
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  })
}

test('the skip link is the first focusable element and moves focus to <main>', async ({ page }) => {
  const route = pages[0]
  await page.goto(url(route.path))
  await ready(page)
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: strings.skipLink[localeOf(route)] })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.locator('#main')).toBeFocused()
})

test('keyboard focus is visible on links and buttons', async ({ page }) => {
  await page.goto(url('/'))
  await ready(page)
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  const outline = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    const s = getComputedStyle(el)
    return { tag: el.tagName, style: s.outlineStyle, width: parseFloat(s.outlineWidth) }
  })
  expect(['A', 'BUTTON']).toContain(outline.tag)
  expect(outline.style).not.toBe('none')
  expect(outline.width).toBeGreaterThan(0)
})

test('the document language and one <main> landmark are present on every page', async ({ page }) => {
  for (const route of pages) {
    await page.goto(url(route.path))
    await expect(page.locator('html')).toHaveAttribute('lang', /^[a-z]{2}/)
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('header')).toHaveCount(1)
    await expect(page.locator('footer')).toHaveCount(1)
  }
})

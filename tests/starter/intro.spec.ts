import { expect, test } from '@playwright/test'
import { openNav, pages, ready, url, userClick } from './helpers'

/**
 * Signature-intro bookkeeping (Master Prompt §5): html.intro is set on every fresh homepage load
 * and refresh (nothing stored), never on other pages, never after in-app navigation, and never
 * with reduced motion. The animation itself is designed per customer.
 */
const hasIntro = (page: import('@playwright/test').Page) => page.evaluate(() => document.documentElement.classList.contains('intro'))

test('a fresh homepage load and every refresh start the intro; content is usable at once', async ({ page }) => {
  await page.goto(url('/'))
  expect(await hasIntro(page)).toBe(true)
  await expect(page.locator('h1')).toBeVisible()
  await ready(page)
  await page.reload()
  expect(await hasIntro(page)).toBe(true)
})

test('other pages never start the intro', async ({ page }) => {
  const other = pages.find((r) => r.path !== '/')
  test.skip(!other, 'single-page site')
  await page.goto(url(other!.path))
  expect(await hasIntro(page)).toBe(false)
})

test('in-app navigation ends the intro and returning home does not replay it', async ({ page }) => {
  const other = pages.find((r) => r.nav && r.path !== '/')
  test.skip(!other, 'single-page site')
  await page.goto(url('/'))
  await ready(page)
  const nav = await openNav(page)
  await userClick(page, nav.locator('[data-nav-link]', { hasText: other!.nav!.label }).first())
  await expect(page.locator('#main')).toBeFocused()
  expect(await hasIntro(page)).toBe(false)
  await page.locator('[data-home-link]').first().click()
  await expect(page.locator('h1')).toBeVisible()
  expect(await hasIntro(page)).toBe(false)
})

test('reduced motion: no intro', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(url('/'))
  expect(await hasIntro(page)).toBe(false)
  await context.close()
})

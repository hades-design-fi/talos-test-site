import { expect, test } from '@playwright/test'
import {
  BASE,
  headerBottom,
  homeOf,
  navOf,
  notFound,
  openNav,
  pages,
  ready,
  scrollY,
  site,
  titleOf,
  topOf,
  trackErrors,
  url,
  userClick,
} from './helpers'

test.describe('direct navigation (GitHub Pages)', () => {
  for (const route of pages) {
    test(`${route.path} loads directly, refreshes and hydrates without errors`, async ({ page }) => {
      const errors = trackErrors(page)
      const res = await page.goto(url(route.path))
      expect(res?.status()).toBe(200)
      await ready(page)
      await expect(page).toHaveTitle(titleOf(route))
      await expect(page.locator('h1')).toHaveCount(1)
      await page.reload()
      await ready(page)
      await expect(page).toHaveTitle(titleOf(route))
      expect(errors).toEqual([])
    })
  }

  test('nested routes also work with a trailing slash', async ({ page }) => {
    const nested = pages.filter((r) => r.path !== '/')
    test.skip(!nested.length, 'single-page site')
    for (const route of nested) {
      const res = await page.goto(url(`${route.path}/`))
      expect(res?.status(), route.path).toBe(200)
      await expect(page).toHaveTitle(titleOf(route))
    }
  })

  test('unknown URLs get the 404 page with HTTP 404 and a way back home', async ({ page }) => {
    const errors = trackErrors(page)
    const res = await page.goto(url('/tata-sivua-ei-ole/alasivu'))
    expect(res?.status()).toBe(404)
    await ready(page)
    await expect(page).toHaveTitle(titleOf(notFound))
    await expect(page.locator('h1')).toHaveCount(1)
    await page.locator('[data-home-link]').first().click()
    await expect(page).toHaveTitle(titleOf(pages.find((r) => r.path === '/')!))
    expect(errors.filter((e) => !/404/.test(e))).toEqual([])
  })

  test('routes are case-sensitive like GitHub Pages (no hydration mismatch on a wrong case)', async ({ page }) => {
    const route = pages.find((r) => /[a-z]/.test(r.path))
    test.skip(!route, 'no route with letters')
    const errors = trackErrors(page)
    const wrong = route!.path.replace(/[a-z]/, (c) => c.toUpperCase())
    const res = await page.goto(url(wrong))
    expect(res?.status()).toBe(404)
    await ready(page)
    await expect(page).toHaveTitle(titleOf(notFound))
    expect(errors.filter((e) => !/404/.test(e))).toEqual([])
  })
})

test.describe('navigation behaviour', () => {
  test('the home page is the first main navigation item ("Etusivu") and the logo links home', async ({ page }) => {
    const start = pages.find((r) => r.path !== '/' && r.kind !== 'notFound') ?? pages[0]
    await page.goto(url(start.path))
    await ready(page)
    const items = navOf(start)
    const nav = await openNav(page)
    const links = nav.locator('[data-nav-link]')
    await expect(links.first()).toHaveText(items[0].label)
    if (site.defaultLocale === 'fi' && start.locale === undefined) await expect(links.first()).toHaveText('Etusivu')
    await expect(links).toHaveCount(items.length)
    if (await page.locator('[data-menu-button]').isVisible()) await page.keyboard.press('Escape')
    await page.locator('[data-home-link]').first().click()
    await expect(page).toHaveTitle(titleOf(homeOf(start)))
    expect(new URL(page.url()).pathname.replace(/\/?$/, '/')).toBe(BASE)
  })

  test('the active page is marked with aria-current in the main navigation', async ({ page }) => {
    const target = pages.find((r) => r.nav && r.path !== '/')
    test.skip(!target, 'no secondary page in the navigation')
    await page.goto(url(target!.path))
    await ready(page)
    const nav = await openNav(page)
    await expect(nav.locator('[data-nav-link][aria-current="page"]')).toHaveText(target!.nav!.label)
  })

  test('menu links open pages at the top; back and forward restore the scroll position', async ({ page }) => {
    const home = pages.find((r) => r.path === '/')!
    const target = navOf(home).find((i) => i.kind === 'page' && i.to !== '/')
    test.skip(!target, 'single-page site')
    await page.goto(url('/'))
    await ready(page)
    const tall = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    test.skip(tall < 900, 'home page too short to test scroll restoration')
    await page.evaluate(() => window.scrollTo(0, 800))
    await expect.poll(() => scrollY(page)).toBe(800)
    await page.waitForTimeout(100)

    const nav = await openNav(page)
    await userClick(page, nav.locator('[data-nav-link]', { hasText: target!.label }).first())
    const route = pages.find((r) => r.path === target!.to)!
    await expect(page).toHaveTitle(titleOf(route))
    expect(await scrollY(page)).toBe(0)
    // No transition curtains or blocking overlays.
    const overlay = await page.evaluate(() =>
      [...document.querySelectorAll('body *')].some((el) => {
        const s = getComputedStyle(el)
        const r = el.getBoundingClientRect()
        return (s.position === 'fixed' || s.position === 'absolute') && s.visibility !== 'hidden' && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9
      }),
    )
    expect(overlay).toBe(false)

    await page.goBack()
    await expect(page).toHaveTitle(titleOf(home))
    await expect.poll(() => scrollY(page)).toBeGreaterThan(700)
    await page.goForward()
    await expect(page).toHaveTitle(titleOf(route))
  })

  test('section links scroll below the sticky header, update the URL and move focus', async ({ page }) => {
    const route = pages.find((r) => r.sections?.length)
    test.skip(!route, 'no route declares sections')
    const section = route!.sections!.at(-1)!
    await page.goto(url(route!.path))
    await ready(page)
    const navItem = navOf(route!).find((i) => i.sectionId === section.id)
    if (navItem) {
      const nav = await openNav(page)
      await userClick(page, nav.locator('[data-nav-link]', { hasText: navItem.label }).first())
    } else {
      await page.locator(`main a[href$="#${section.id}"]`).first().click()
    }
    await expect(page).toHaveURL(new RegExp(`#${section.id}$`))
    await expect(page.locator(`#${section.id}`)).toBeInViewport()
    await expect.poll(async () => (await topOf(page, `#${section.id}`)) - (await headerBottom(page)), { timeout: 4000 }).toBeGreaterThanOrEqual(-2)
    await expect(page.locator(`#${section.id}`)).toBeFocused()
  })

  test('direct #fragment URLs land the section below the sticky header', async ({ page }) => {
    const route = pages.find((r) => r.sections?.length)
    test.skip(!route, 'no route declares sections')
    const section = route!.sections!.at(-1)!
    await page.goto(url(`${route!.path}#${section.id}`))
    await ready(page)
    await expect(page.locator(`#${section.id}`)).toBeInViewport()
    await expect.poll(async () => (await topOf(page, `#${section.id}`)) - (await headerBottom(page)), { timeout: 4000 }).toBeGreaterThanOrEqual(-2)
    // Aligned just below the header – unless the section is so close to the end of the page that
    // the page cannot scroll any further.
    await expect
      .poll(
        async () => {
          const gap = (await topOf(page, `#${section.id}`)) - (await headerBottom(page))
          const atEnd = await page.evaluate(() => Math.ceil(window.scrollY + window.innerHeight) >= document.documentElement.scrollHeight - 1)
          return gap < 80 || atEnd
        },
        { timeout: 4000 },
      )
      .toBe(true)
  })

  test('the home link on the home page returns to the top', async ({ page }) => {
    await page.goto(url('/'))
    await ready(page)
    const tall = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    test.skip(tall < 600, 'home page too short')
    await page.evaluate(() => window.scrollTo(0, 500))
    await expect.poll(() => scrollY(page)).toBe(500)
    await userClick(page, page.locator('[data-home-link]').first())
    await expect.poll(() => scrollY(page), { timeout: 4000 }).toBe(0)
  })

  test('mobile menu: Escape closes it and returns focus; navigation closes it', async ({ page }) => {
    await page.goto(url('/'))
    await ready(page)
    const button = page.locator('[data-menu-button]')
    test.skip(!(await button.isVisible()), 'no mobile menu at this viewport')
    await button.click()
    const nav = page.locator('[data-nav="mobile"]')
    await expect(nav).toBeVisible()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(nav).toBeHidden()
    await expect(button).toBeFocused()
    await button.click()
    await nav.locator('[data-nav-link]').last().click()
    await expect(nav).toBeHidden()
  })

  test('route changes move focus to <main> and announce the new page', async ({ page }) => {
    const target = pages.find((r) => r.nav && r.path !== '/')
    test.skip(!target, 'single-page site')
    await page.goto(url('/'))
    await ready(page)
    const nav = await openNav(page)
    await userClick(page, nav.locator('[data-nav-link]', { hasText: target!.nav!.label }).first())
    await expect(page.locator('#main')).toBeFocused()
    await expect(page.locator('[data-route-announcer]')).toHaveText(titleOf(target!))
  })
})

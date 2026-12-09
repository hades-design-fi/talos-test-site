/**
 * Helpers of the GENERIC starter suite. The tests discover routes from src/routes.ts and rely on
 * the markup contract of the core primitives (data-* test hooks), never on example content:
 *
 *   [data-home-link]     logo/home link                 [data-nav="main"|"mobile"]  navigation
 *   [data-nav-link]      main navigation links          [data-menu-button]          menu toggle
 *   [data-demo-notice]   footer "Konseptidemo"          form[data-form]             forms
 *   [data-field]         form controls                  [data-error-summary]        errors
 *   [data-form-status]   submission result              #main                       main landmark
 */
import { expect, type Locator, type Page } from '@playwright/test'
import { site } from '../../site.config'
import { LOCALE_META } from '../../src/core/i18n/locales'
import { strings } from '../../src/core/i18n/strings'
import { fullTitle, homePathFor, isIndexable, navItems, notFoundRoute, pageRoutes, routeLocale, type RouteDef } from '../../src/core/routing/routes'
import { routes } from '../../src/routes'
import { build } from '../env'

export { build, LOCALE_META, routes, site, strings }
export type { RouteDef }

export const BASE = build.basePath
export const url = (path = '/') => BASE + path.replace(/^\//, '')
export const pages = pageRoutes(routes)
export const notFound = notFoundRoute(routes)
export const titleOf = (route: RouteDef) => fullTitle(route, site)
export const localeOf = (route: RouteDef) => routeLocale(route, site)
export const homeOf = (route: RouteDef) => pages.find((r) => r.path === homePathFor(localeOf(route), site))!
export const navOf = (route: RouteDef) => navItems(routes, localeOf(route), site)
export { isIndexable }

/** Wait until React has hydrated (SiteShell sets window.__appReady); `timeout` in ms, default: the test's limit. */
export const ready = (page: Page, timeout?: number) => page.waitForFunction(() => window.__appReady === true, undefined, { timeout })

/** Collect uncaught errors and console errors (hydration mismatches show up here). */
export function trackErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return errors
}

export const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/** Bottom edge of the sticky header in viewport coordinates. */
export const headerBottom = (page: Page) => page.evaluate(() => document.querySelector('header')?.getBoundingClientRect().bottom ?? 0)

/** Top of an element in viewport coordinates. */
export const topOf = (page: Page, selector: string) => page.locator(selector).evaluate((el) => el.getBoundingClientRect().top)

/**
 * Click like a user at the element's current position, without Playwright's scroll-into-view
 * (which would move the page and distort scroll-position assertions).
 */
export async function userClick(page: Page, locator: Locator) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('element is not visible')
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
}

/** The visible main navigation; opens the mobile menu when needed. */
export async function openNav(page: Page): Promise<Locator> {
  const main = page.locator('[data-nav="main"]')
  if (await main.isVisible()) return main
  const button = page.locator('[data-menu-button]')
  await expect(button, 'mobile layouts need a [data-menu-button] toggle').toBeVisible()
  await userClick(page, button)
  const mobile = page.locator('[data-nav="mobile"]')
  await expect(mobile).toBeVisible()
  return mobile
}

/** The first page route that renders a form (discovered from the prerendered HTML). */
export async function findFormRoute(request: { get(url: string): Promise<{ text(): Promise<string> }> }): Promise<RouteDef | null> {
  for (const route of pages) {
    const html = await (await request.get(url(route.path))).text()
    if (/<form[^>]*data-form=/.test(html)) return route
  }
  return null
}

/** Fill every visible control of a form with valid synthetic data (repeats for conditional fields). */
export async function fillValid(form: Locator) {
  for (let pass = 0; pass < 3; pass++) {
    for (const el of await form.locator('[data-field]').all()) {
      if (!(await el.isVisible())) continue
      const type = await el.getAttribute('data-field')
      if (type === 'radio') {
        const name = await el.getAttribute('name')
        if (!(await form.locator(`input[type="radio"][name="${name}"]:checked`).count())) await el.check()
      } else if (type === 'checkbox') {
        if ((await el.getAttribute('required')) !== null) await el.check()
      } else if (type === 'select') {
        if (!(await el.inputValue())) await el.selectOption({ index: 1 })
      } else if (!(await el.inputValue())) {
        const value =
          type === 'email'
            ? 'testi@example.com'
            : type === 'tel'
              ? '040 123 4567'
              : type === 'textarea'
                ? 'Tämä on synteettinen testiviesti lomakkeen tarkistusta varten.'
                : 'Testi Henkilö'
        await el.fill(value)
      }
    }
  }
}

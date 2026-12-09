/**
 * Demo → production transition, tested on a production-mode build of this project
 * (playwright project "production-preview", built on the fly with PRODUCTION_PREVIEW_ENV).
 * No FORM_ENDPOINT, Turnstile site key or analytics ID is configured: production mode alone must
 * remove the demo safeguards but must NOT activate any real service.
 */
import { expect, test } from '@playwright/test'
import { site } from '../../site.config'
import { strings } from '../../src/core/i18n/strings'
import { fullTitle, isIndexable, pageRoutes, privacyRouteFor, routeLocale } from '../../src/core/routing/routes'
import { routes } from '../../src/routes'
import { productionBuild } from '../env'
import { fillValid } from './helpers'

const pages = pageRoutes(routes)
const at = (path: string) => (path === '/' ? productionBuild.siteUrl : `${productionBuild.siteUrl}${path.slice(1)}`)
const ready = (page: import('@playwright/test').Page) => page.waitForFunction(() => window.__appReady === true)

test('indexable pages: index, follow + canonical on the production URL; no demo notice anywhere', async ({ request }) => {
  for (const route of pages) {
    const html = await (await request.get(at(route.path))).text()
    expect(html, route.path).not.toMatch(/Konseptidemo|data-demo-notice/)
    if (!isIndexable(route)) continue
    expect(html, route.path).toContain('<meta name="robots" content="index, follow" data-head />')
    expect(html, route.path).toContain(`<link rel="canonical" href="${at(route.path)}" data-head />`)
  }
  const notFound = await request.get(at('/ei-ole-olemassa'))
  expect(notFound.status()).toBe(404)
  expect(await notFound.text()).toMatch(/<meta name="robots" content="noindex/)
})

test('sitemap.xml lists every indexable page and robots.txt points to it', async ({ request }) => {
  const sitemap = await (await request.get(at('/sitemap.xml'))).text()
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  expect(locs.sort()).toEqual(pages.filter(isIndexable).map((r) => at(r.path)).sort())
  const robots = await (await request.get(at('/robots.txt'))).text()
  expect(robots).toContain(`Sitemap: ${productionBuild.siteUrl}sitemap.xml`)
})

test('the hydrated production pages show no demo notice and log no errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  for (const route of pages) {
    await page.goto(at(route.path))
    await ready(page)
    await expect(page).toHaveTitle(fullTitle(route, site))
    await expect(page.locator('[data-demo-notice]')).toHaveCount(0)
    expect(await page.locator('body').innerText()).not.toMatch(/konseptidemo/i)
  }
  expect(errors).toEqual([])
})

test('production mode alone activates nothing: the form is disabled, no Turnstile, no analytics, no external requests', async ({ page }) => {
  let formRoute = null
  for (const route of pages) {
    const html = await (await page.request.get(at(route.path))).text()
    if (/data-form=/.test(html)) {
      formRoute = route
      break
    }
  }
  test.skip(!formRoute, 'no page renders a form')
  const external: string[] = []
  page.on('request', (r) => {
    if (new URL(r.url()).origin !== new URL(productionBuild.siteUrl).origin) external.push(r.url())
  })
  await page.goto(at(formRoute!.path))
  await ready(page)
  const form = page.locator('form[data-form]').first()
  await expect(form).toHaveAttribute('data-form-transport', 'disabled')
  await expect(form.locator('button[type="submit"]')).toBeEnabled()
  await fillValid(form)
  await form.locator('button[type="submit"]').click()
  await expect(form.locator('[data-form-status]')).toHaveText(strings.formNotConfigured[routeLocale(formRoute!, site)])
  expect(external).toEqual([])
  expect(await page.evaluate(() => typeof (window as unknown as { gtag?: unknown }).gtag)).toBe('undefined')
  expect(await page.context().cookies()).toEqual([])

  // The privacy notice says the form is not in use – it never describes a service that is off.
  await page.goto(at(privacyRouteFor(routes, site.defaultLocale, site)!.path))
  await ready(page)
  await expect(page.locator('[data-privacy-notice]')).toHaveAttribute('data-privacy-form', 'disabled')
  await expect(page.locator('[data-privacy-notice]')).not.toContainText(/Turnstile|Apps Script/)
})

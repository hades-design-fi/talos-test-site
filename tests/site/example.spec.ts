/**
 * CUSTOMER-SPECIFIC TESTS – write these for every website: real headings and CTAs, verified
 * contact details (tel:/mailto:), conditional form logic, maps, galleries and other business
 * features. This file tests the starter's example interface (src/examples) and is replaced
 * together with it. Use synthetic test data only.
 */
import { expect, test } from '@playwright/test'
import { site } from '../../site.config'
import { ready, url } from '../starter/helpers'

const hermes = site.package === 'hermes'

test('hermes example: the hero CTA scrolls to the contact section', async ({ page }) => {
  test.skip(!hermes, 'Hermes example only')
  await page.goto(url('/'))
  await ready(page)
  await page.getByRole('link', { name: 'Ota yhteyttä' }).first().click()
  await expect(page).toHaveURL(/#yhteys$/)
  await expect(page.locator('#yhteys')).toBeInViewport()
  await expect(page.locator('form[data-form="contact"]')).toBeVisible()
})

test('hermes example: the simple form has exactly name, email, optional phone and message', async ({ page }) => {
  test.skip(!hermes, 'Hermes example only')
  await page.goto(url('/'))
  await ready(page)
  const form = page.locator('form[data-form="contact"]')
  await expect(form.locator('[data-field]')).toHaveCount(4)
  await expect(form.locator('[name="name"]')).toHaveAttribute('required', '')
  await expect(form.locator('[name="email"]')).toHaveAttribute('type', 'email')
  await expect(form.locator('[name="phone"]')).not.toHaveAttribute('required', '')
  await expect(form.locator('[name="phone"]')).toHaveAttribute('autocomplete', 'tel')
  await expect(form.locator('select, input[type="radio"]')).toHaveCount(0)
})

test('apollo example: the conditional field appears only for "Muu asia" and is then required', async ({ page }) => {
  test.skip(hermes, 'multi-page example only')
  await page.goto(url('/yhteystiedot'))
  await ready(page)
  const form = page.locator('form[data-form="inquiry"]')
  await expect(form.locator('button[type="submit"]')).toBeEnabled()
  const details = form.getByLabel('Kuvaile tarpeesi lyhyesti')
  await expect(details).toHaveCount(0)
  await form.getByLabel('Muu asia').check()
  await expect(details).toBeVisible()
  await form.getByLabel('Nimi').fill('Testi Henkilö')
  await form.getByLabel('Sähköposti').fill('testi@example.com')
  await form.locator('button[type="submit"]').click()
  await expect(form.locator('[data-error-summary]')).toContainText('Kuvaile tarpeesi lyhyesti')
  await form.getByLabel('Esimerkkipalvelu A').check()
  await expect(details).toHaveCount(0)
  await form.locator('button[type="submit"]').click()
  await expect(form.locator('[data-form-status="demo"]')).toBeVisible()
})

test('apollo example: the nested service page has breadcrumb structured data', async ({ request }) => {
  test.skip(hermes, 'multi-page example only')
  const html = await (await request.get(url('/palvelut/esimerkkipalvelu'))).text()
  const blocks = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
  const crumbs = blocks.find((b) => b['@type'] === 'BreadcrumbList')
  expect(crumbs.itemListElement.map((i: { name: string }) => i.name)).toEqual(['Etusivu', 'Palvelut', 'Esimerkkipalvelu'])
  // No business data is invented: without verified facts in site.config.ts there is none.
  expect(JSON.stringify(blocks)).not.toMatch(/LocalBusiness|aggregateRating|review/i)
})

test('zeus multilingual example: the language switch keeps the equivalent page', async ({ page }) => {
  test.skip(!site.locales.includes('en'), 'only when site.locales includes "en"')
  await page.goto(url('/palvelut'))
  await ready(page)
  await page.locator('a[hreflang="en"]').first().click()
  await expect(page).toHaveURL(/\/en\/services$/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.locator('[data-nav-link]').first()).toHaveText('Home')
})

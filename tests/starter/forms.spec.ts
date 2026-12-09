import { expect, test, type Page } from '@playwright/test'
import { build, fillValid, findFormRoute, localeOf, ready, strings, url, type RouteDef } from './helpers'

let formRoute: RouteDef | null = null

test.beforeAll(async ({ request }) => {
  formRoute = await findFormRoute(request)
})

async function openForm(page: Page) {
  test.skip(!formRoute, 'no page renders a form')
  await page.goto(url(formRoute!.path))
  await ready(page)
  const form = page.locator('form[data-form]').first()
  await form.scrollIntoViewIfNeeded()
  // The submit button is disabled until hydration (no premature native submit).
  await expect(form.locator('button[type="submit"]')).toBeEnabled()
  return form
}

test('the prerendered submit button is disabled until the app has hydrated', async ({ request }) => {
  test.skip(!formRoute, 'no page renders a form')
  const html = await (await request.get(url(formRoute!.path))).text()
  expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled=""/)
})

test('an empty submit shows a focused error summary, marks the fields and keeps the input', async ({ page }) => {
  const form = await openForm(page)
  const message = form.locator('textarea[data-field]').first()
  const kept = 'Tämä syöte säilyy virheiden jälkeen.'
  if (await message.count()) await message.fill(kept)
  await form.locator('button[type="submit"]').click()
  const summary = form.locator('[data-error-summary]')
  await expect(summary).toBeVisible()
  await expect(summary).toBeFocused()
  await expect(summary).toHaveAttribute('role', 'alert')
  const invalid = form.locator('[aria-invalid="true"]')
  expect(await invalid.count()).toBeGreaterThan(0)
  // Each invalid control points to its error message.
  const first = invalid.first()
  const describedBy = await first.getAttribute('aria-describedby')
  expect(describedBy).toBeTruthy()
  await expect(page.locator(`[id="${describedBy}"]`)).toBeVisible()
  if (await message.count()) await expect(message).toHaveValue(kept)
  // Correcting all fields clears the errors.
  await fillValid(form)
  await expect(form.locator('[aria-invalid="true"]')).toHaveCount(0)
})

test('invalid email addresses are rejected with a helpful message', async ({ page }) => {
  const form = await openForm(page)
  const email = form.locator('input[data-field="email"]').first()
  test.skip(!(await email.count()), 'form has no email field')
  await fillValid(form)
  await email.fill('ei-sahkoposti')
  await form.locator('button[type="submit"]').click()
  await expect(form.locator('[data-error-summary]')).toContainText(strings.fieldEmail[localeOf(formRoute!)])
  await expect(email).toHaveAttribute('aria-invalid', 'true')
})

test('demo submission sends nothing, stores nothing, says so and blocks double submits', async ({ page }) => {
  test.skip(build.mode !== 'demo', 'demo builds only')
  const form = await openForm(page)
  const origin = new URL(page.url()).origin
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' || new URL(r.url()).origin !== origin) outgoing.push(`${r.method()} ${r.url()}`)
  })
  await page.evaluate(() => {
    ;(window as unknown as { __submits: number }).__submits = 0
    window.addEventListener('starter:demo-submit', () => (window as unknown as { __submits: number }).__submits++)
  })
  await expect(form).toHaveAttribute('data-form-transport', 'demo')
  await fillValid(form)
  await form.locator('button[type="submit"]').dblclick()
  const status = form.locator('[data-form-status]')
  await expect(status).toHaveAttribute('data-form-status', 'demo')
  await expect(status).toHaveText(strings.formDemo[localeOf(formRoute!)])
  await expect(status).toBeFocused()
  expect(await page.evaluate(() => (window as unknown as { __submits: number }).__submits)).toBe(1)
  expect(outgoing).toEqual([])
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length + document.cookie.length)).toBe(0)
  expect(await page.context().cookies()).toEqual([])
})

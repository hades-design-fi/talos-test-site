import { expect, test } from '@playwright/test'
import { pages, ready, url } from './helpers'

/**
 * Master Prompt §15 "Mandatory Pointer Cursor for Interactive Elements": every enabled clickable
 * element shows cursor: pointer over its whole area; disabled controls, text inputs and
 * non-interactive elements do not. Same list as the base style in src/styles/index.css.
 */
const INTERACTIVE = [
  'a[href]',
  'area[href]',
  'button',
  'summary',
  'select',
  "input:is([type='checkbox'], [type='radio'], [type='button'], [type='submit'], [type='reset'], [type='image'], [type='file'], [type='color'], [type='range'])",
  "label:has(input:is([type='checkbox'], [type='radio']))",
  ...['button', 'link', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option', 'switch', 'checkbox', 'radio', 'treeitem'].map((r) => `[role='${r}']`),
].join(', ')

test('enabled interactive elements show the pointer over their whole area, and nothing else does', async ({ page }) => {
  const problems: string[] = []
  for (const route of pages) {
    await page.goto(url(route.path))
    await ready(page)
    const found = await page.evaluate((selector) => {
      const out: string[] = []
      const describe = (el: Element) => {
        const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
        return `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}> "${text}"`
      }
      const cursor = (el: Element) => getComputedStyle(el).cursor
      const disabled = (el: Element) => el.matches(':disabled') || el.closest("[aria-disabled='true']") !== null
      const textEntry = (el: Element) =>
        el.matches(
          "textarea, [contenteditable=''], [contenteditable='true'], input:not([type='checkbox'], [type='radio'], [type='button'], [type='submit'], [type='reset'], [type='image'], [type='file'], [type='color'], [type='range'], [type='hidden'])",
        )
      const visible = (el: Element) => el.checkVisibility()

      for (const el of document.querySelectorAll(selector)) {
        if (!visible(el)) continue
        if (disabled(el)) {
          if (cursor(el) === 'pointer') out.push(`disabled ${describe(el)} shows the pointer`)
          continue
        }
        if (cursor(el) !== 'pointer') out.push(`${describe(el)} has cursor "${cursor(el)}"`)
        for (const part of el.querySelectorAll('*')) {
          if (textEntry(part) || disabled(part) || !visible(part)) continue
          if (cursor(part) !== 'pointer') out.push(`part <${part.tagName.toLowerCase()}> of ${describe(el)} has cursor "${cursor(part)}"`)
        }
      }

      for (const el of document.body.querySelectorAll('*')) {
        if (!visible(el) || cursor(el) !== 'pointer') continue
        if (textEntry(el)) out.push(`text field ${describe(el)} shows the pointer`)
        else if (!el.closest(selector) && !(el.closest('label') as HTMLLabelElement | null)?.control?.matches("[type='checkbox'], [type='radio']"))
          out.push(`non-interactive ${describe(el)} shows the pointer`)
      }
      return out
    }, INTERACTIVE)
    problems.push(...found.map((p) => `${route.path}: ${p}`))
  }
  expect([...new Set(problems)]).toEqual([])
})

test('the base style gives every kind of enabled control the pointer – and only those', async ({ page }) => {
  await page.goto(url('/'))
  await ready(page)
  const cursors = await page.evaluate(() => {
    const box = document.createElement('div')
    box.innerHTML = `
      <button data-k="button">Button <svg data-k="button-icon" width="8" height="8"></svg></button>
      <button data-k="button-disabled" disabled>Disabled</button>
      <a data-k="link" href="#x"><span data-k="link-text">Link</span><img data-k="link-image" alt="" width="1" height="1"></a>
      <a data-k="anchor-without-href">Anchor</a>
      <div data-k="custom-button" role="button" tabindex="0"><span data-k="custom-button-text">Custom</span></div>
      <div data-k="custom-disabled" role="button" tabindex="0" aria-disabled="true">Custom off</div>
      <div role="tablist"><span data-k="tab" role="tab" tabindex="0">Tab</span></div>
      <span data-k="switch" role="switch" aria-checked="false" tabindex="0">Switch</span>
      <label data-k="checkbox-label"><input data-k="checkbox" type="checkbox"> Check</label>
      <label data-k="radio-label"><input data-k="radio" type="radio" name="r"> Radio</label>
      <label data-k="checkbox-label-disabled"><input type="checkbox" disabled> Off</label>
      <details><summary data-k="summary">Accordion</summary><p data-k="details-content">Body</p></details>
      <select data-k="select"><option>1</option></select>
      <input data-k="submit" type="submit" value="Send">
      <label data-k="text-label">Name <input data-k="text" type="text"></label>
      <textarea data-k="textarea"></textarea>
      <input data-k="email" type="email">
      <p data-k="paragraph">Text</p>
      <div data-k="decorative" aria-hidden="true"></div>`
    document.body.append(box)
    const result = Object.fromEntries([...box.querySelectorAll<HTMLElement>('[data-k]')].map((el) => [el.dataset.k, getComputedStyle(el).cursor]))
    box.remove()
    return result
  })

  const pointer = ['button', 'button-icon', 'link', 'link-text', 'link-image', 'custom-button', 'custom-button-text', 'tab', 'switch', 'checkbox-label', 'checkbox', 'radio-label', 'radio', 'summary', 'select', 'submit']
  const notAllowed = ['button-disabled', 'custom-disabled', 'checkbox-label-disabled']
  const notPointer = ['anchor-without-href', 'details-content', 'text-label', 'text', 'textarea', 'email', 'paragraph', 'decorative']
  for (const k of pointer) expect(cursors[k], k).toBe('pointer')
  for (const k of notAllowed) expect(cursors[k], k).toBe('not-allowed')
  for (const k of notPointer) expect(cursors[k], k).not.toBe('pointer')
})

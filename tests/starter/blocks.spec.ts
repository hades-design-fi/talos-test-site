import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ContentZone } from '../../src/core/content/ContentZone'
import type { TemplateEntry } from '../../src/core/content/types'

/**
 * Extreme-content tests for the content blocks (docs/TALOS.md): every block with minimum and maximum
 * data, rendered with the project's real components and its built CSS, at each project's viewport.
 * No horizontal overflow, no axe violations. Rendered with setContent, so no test route ever reaches
 * the production build or the sitemap. Requires `npm run build` first (the CSS comes from dist/).
 */
const css = (() => {
  const dir = path.resolve(import.meta.dirname, '../../dist/assets')
  try {
    return readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => readFileSync(path.join(dir, f), 'utf8')).join('\n')
  } catch {
    return ''
  }
})()

const long = (n: number) => 'Pitkäsanainenkesäteatterinäytöksentiedote '.repeat(Math.ceil(n / 42)).slice(0, n)
const image = { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: 'Esimerkkikuva lavalta', width: 1600, height: 900 }

const template: TemplateEntry[] = [
  { block: 'text', from: 'intro' },
  { block: 'imageText', from: 'feature' },
  { block: 'cardGrid', from: 'cards' },
  { block: 'gallery', from: 'images' },
  { block: 'schedule', from: 'showtimes' },
  { block: 'priceList', from: 'prices' },
  { block: 'eventList', from: 'events' },
  { block: 'infoBox', from: 'notices[]' },
  { block: 'cta', from: 'link' },
]

const minimum = {
  intro: { paragraphs: ['Lyhyt.'] },
  cards: [{ title: 'A' }],
  images: [image],
  showtimes: [{ date: '2027-06-19', title: 'A' }],
  prices: [{ item: 'A', price: '1 €' }],
  events: [{ title: 'A', date: '2027-06-19' }],
  notices: [{ heading: 'A', text: 'B', tone: 'info' }],
  link: { label: 'Liput', href: '/liput' },
}

const maximum = {
  intro: { heading: long(80), paragraphs: Array.from({ length: 6 }, () => long(600)) },
  feature: { heading: long(80), paragraphs: Array.from({ length: 6 }, () => long(600)), image },
  cards: Array.from({ length: 12 }, () => ({ title: long(120), text: long(600), image, date: '2027-06-19' })),
  // A gallery has no design limit; 1000 is the storage safeguard. The rest open from "show more".
  images: Array.from({ length: 1000 }, (_, i) => ({ ...image, alt: `Kuva lavalta ${i + 1}` })),
  showtimes: Array.from({ length: 60 }, (_, i) => ({ date: '2027-06-19', time: '18:00', title: long(120), place: long(120), status: i % 7 ? 'scheduled' : 'cancelled' })),
  prices: Array.from({ length: 30 }, () => ({ category: long(60), item: long(120), price: '1 299,90 €', unit: long(30), note: long(300) })),
  events: Array.from({ length: 50 }, () => ({ title: long(120), date: '2027-06-19', time: '19:00–23:00', place: long(120), description: long(600) })),
  notices: [
    { heading: long(80), text: long(300), tone: 'info' },
    { heading: long(80), text: long(300), tone: 'warning' },
  ],
  link: { label: long(40), href: '/liput' },
}

function html(record: Record<string, unknown>): string {
  const body = renderToStaticMarkup(createElement('main', null, createElement('h1', null, 'Sisältölohkot'), createElement(ContentZone, { record, template, today: '2027-01-01' })))
  return `<!doctype html><html lang="fi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sisältölohkot</title><style>${css}</style></head><body>${body}</body></html>`
}

for (const [name, record] of Object.entries({ minimum, maximum })) {
  test(`content blocks with ${name} data: no horizontal overflow and no axe violations`, async ({ page }) => {
    await page.setContent(html(record))
    // Open the gallery's "show more" (when there is one), so the whole gallery is measured.
    const more = page.locator('[data-block="gallery"] summary')
    if ((await more.count()) > 0) await more.click()
    const overflow = await page.evaluate(() => {
      const width = document.documentElement.clientWidth
      return [...document.querySelectorAll('[data-block] *, [data-block]')]
        .filter((el) => el.getBoundingClientRect().right > width + 1)
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}[${el.closest('[data-block]')?.getAttribute('data-block')}]`)
    })
    expect(overflow).toEqual([])
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)).toEqual([])
  })
}

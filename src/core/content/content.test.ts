import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { resolveHref } from '../../blocks'
import { ContentZone, resolveTemplate } from './ContentZone'
import { isActive, isAllowedLink, validateRecord, validators } from './limits'
import type { TalosContract, TemplateEntry } from './types'

const root = path.resolve(import.meta.dirname, '../../..')
const contract = JSON.parse(readFileSync(path.join(root, 'src/content/talos.json'), 'utf8')) as TalosContract

describe('project content (src/content)', () => {
  it('every managed record is valid against its template', () => {
    for (const section of contract.sections) {
      const record: unknown = JSON.parse(readFileSync(path.join(root, section.record), 'utf8'))
      expect(validateRecord(record, section.template, contract), `${section.id} (${section.record})`).toEqual([])
    }
  })
})

const theatre: TemplateEntry[] = [
  { block: 'text', from: 'intro' },
  { block: 'schedule', from: 'showtimes' },
  { block: 'priceList', from: 'tickets' },
  { block: 'gallery', from: 'images' },
  { block: 'infoBox', from: 'notices[]' },
  { block: 'imageText', from: 'sections[]' },
  { block: 'cta', from: 'ticketLink' },
]
const image = { src: '/media/talos/a.webp', alt: 'Lava', width: 1200, height: 800 }
const small = { period: '2026', intro: { paragraphs: ['Kesä 2026.'] }, showtimes: [{ date: '2026-06-20', title: 'Nummisuutarit' }], tickets: [{ item: 'Aikuiset', price: '22 €' }] }
const rich = {
  period: '2027',
  intro: { heading: 'Tukkijoella', paragraphs: ['Teuvo Pakkalan klassikko.', 'Kuunsillan lavalla.'] },
  showtimes: [
    { date: '2027-06-19', time: '18:00', title: 'Tukkijoella' },
    { date: '2027-06-20', time: '14:00', title: 'Tukkijoella', status: 'cancelled' },
  ],
  tickets: [{ item: 'Aikuiset', price: '25 €' }, { item: 'Lapset', price: '12 €' }],
  images: [image, { ...image, src: '/media/talos/b.webp' }],
  notices: [
    { heading: 'Lisäesityksiä', text: 'Heinäkuussa kolme lisäesitystä.', tone: 'info' },
    { heading: 'Vanha', text: 'Ei enää voimassa.', tone: 'info', validUntil: '2027-01-01' },
  ],
  sections: [{ heading: 'Väliaikatarjoilu', paragraphs: ['Kahvila palvelee väliajalla.'], image }],
  ticketLink: { label: 'Osta liput', href: '/liput' },
}

describe('validators', () => {
  it('accept a small and a rich record from the same template', () => {
    expect(validateRecord(small, theatre)).toEqual([])
    expect(validateRecord(rich, theatre)).toEqual([])
  })
  it('reject limits, missing currency, small images, bad dates and unknown links', () => {
    const bad = {
      intro: { heading: 'x'.repeat(81), paragraphs: [] },
      showtimes: [{ date: '19.6.2027', title: 'X' }],
      tickets: [{ item: 'Aikuiset', price: '25' }],
      images: [{ ...image, width: 600 }],
      ticketLink: { label: 'Liput', href: 'https://phishing.example/' },
    }
    const problems = validateRecord(bad, theatre, { allowedLinks: ['https://www.lippu.fi/'] })
    expect(problems.join('\n')).toMatch(/intro.heading: longer than 80/)
    expect(problems.join('\n')).toMatch(/showtimes\[0\].date: ISO date/)
    expect(problems.join('\n')).toMatch(/tickets\[0\].price: amount with currency/)
    expect(problems.join('\n')).toMatch(/images\[0\]: at least 800 px/)
    expect(problems.join('\n')).toMatch(/ticketLink.href: link not allowed/)
  })
  it('accept an empty list as "no block"', () => {
    expect(validateRecord({ showtimes: [], notices: [] }, theatre)).toEqual([])
  })
  it('enforce list sizes', () => {
    expect(validators.cardGrid([], 'cards')).toContain('cards: 1–12 items allowed, found 0')
    expect(validators.cardGrid(Array.from({ length: 13 }, () => ({ title: 'X' })), 'cards')[0]).toMatch(/found 13/)
  })
  it('prefix internal links with the base path only', () => {
    expect(resolveHref('/#yhteys', '/talos-test-site/')).toBe('/talos-test-site/#yhteys')
    expect(resolveHref('/liput', '/')).toBe('/liput')
    expect(resolveHref('https://www.lippu.fi/x', '/demo/')).toBe('https://www.lippu.fi/x')
  })
  it('allow internal paths and allowlisted links only', () => {
    expect(isAllowedLink('/liput', [])).toBe(true)
    expect(isAllowedLink('//evil.example', [])).toBe(false)
    expect(isAllowedLink('https://www.lippu.fi/tapahtuma/1', ['https://www.lippu.fi/'])).toBe(true)
  })
})

describe('resolveTemplate', () => {
  it('drops blocks without data and renders the small record with three blocks', () => {
    expect(resolveTemplate(small, theatre, '2026-05-01').map((b) => b.block)).toEqual(['text', 'schedule', 'priceList'])
  })
  it('repeats [] fields per item and hides expired items', () => {
    const blocks = resolveTemplate(rich, theatre, '2027-03-15').map((b) => b.block)
    expect(blocks).toEqual(['text', 'schedule', 'priceList', 'gallery', 'infoBox', 'imageText', 'cta'])
  })
  it('isActive respects validFrom and validUntil inclusively', () => {
    expect(isActive({ validFrom: '2027-06-25', validUntil: '2027-06-26' }, '2027-06-26')).toBe(true)
    expect(isActive({ validUntil: '2027-06-26' }, '2027-06-27')).toBe(false)
  })
})

describe('gallery without a fixed capacity', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ src: `/media/talos/${i}.webp`, thumb: `/media/talos/${i}-640.webp`, alt: `Kuva ${i}`, width: 1600, height: 900 }))

  it('accepts a large gallery up to the storage safeguard, and no image twice', () => {
    expect(validators.gallery(many(1000), 'images')).toEqual([])
    expect(validators.gallery(many(1001), 'images')).toEqual(['images: 1–1000 items allowed, found 1001'])
    const [first] = many(1)
    expect(validators.gallery([first, first], 'images')).toEqual(['images[1]: the same image twice'])
    expect(validators.gallery([{ ...first, thumb: '' }], 'images')).toEqual(['images[0].thumb: text required'])
  })

  it('shows the newest images first, the rest behind a native "show more", thumbnails under the base path', () => {
    const html = renderToStaticMarkup(createElement(ContentZone, { record: { images: many(30) }, template: [{ block: 'gallery', from: 'images' }], basePath: '/demo/', moreLabel: 'Lisää kuvia' }))
    const [shown, more] = html.split('<details>')
    expect(shown?.match(/<li>/g)).toHaveLength(12)
    expect(more?.match(/<li>/g)).toHaveLength(18)
    expect(more).toContain('<summary>Lisää kuvia (18)</summary>')
    expect(shown?.indexOf('Kuva 0')).toBeLessThan(shown?.indexOf('Kuva 1') ?? 0)
    expect(html).toContain('href="/demo/media/talos/0.webp"')
    // HTML attribute names are case-insensitive: React writes srcSet, browsers read srcset.
    expect(html).toMatch(/srcset="\/demo\/media\/talos\/0-640\.webp 640w, \/demo\/media\/talos\/0\.webp 1600w"/i)
    expect(html.match(/loading="lazy"/g)).toHaveLength(30)
  })

  it('needs no "show more" for a small gallery, and works without thumbnails', () => {
    const html = renderToStaticMarkup(createElement(ContentZone, { record: { images: [image] }, template: [{ block: 'gallery', from: 'images' }] }))
    expect(html).not.toContain('<details>')
    expect(html).toContain('src="/media/talos/a.webp"')
    expect(html).not.toMatch(/srcset/i)
  })
})

import { describe, expect, it } from 'vitest'
import { site, type SiteConfig } from '../../../site.config'
import type { RouteDef } from '../routing/routes'
import { buildHead, renderHeadTags } from './head'
import { businessJsonLd } from './jsonld'

const routes: RouteDef[] = [
  { id: 'home', path: '/', title: 'Etusivu', description: 'Kuvaus "lainaus" & <tagi>', nav: { label: 'Etusivu', order: 0 }, translationKey: 'home' },
  { id: 'services', path: '/palvelut', title: 'Palvelut', description: 'Palvelut', translationKey: 'services', nav: { label: 'Palvelut', order: 1 } },
  { id: 'detail', path: '/palvelut/a', title: 'A', description: 'A', jsonLd: ({ url }) => [{ '@type': 'Service', url }] },
  { id: 'thanks', path: '/kiitos', title: 'Kiitos', description: 'k', indexable: false },
  { id: 'home-en', path: '/en', locale: 'en', title: 'Home', description: 'h', translationKey: 'home' },
  { id: 'services-en', path: '/en/services', locale: 'en', title: 'Services', description: 's', translationKey: 'services' },
  { id: 'notFound', path: '/404', kind: 'notFound', title: 'Ei löytynyt', description: 'n' },
]
// Explicit test configuration: independent of the project's own site.config.ts values.
const base: SiteConfig = { ...site, business: { ...site.business, legalName: '' }, seo: { ...site.seo, ogImage: '', ogImageAlt: '' } }
const multi: SiteConfig = { ...base, locales: ['fi', 'en'] }
const head = (id: string, mode: 'demo' | 'production', config: SiteConfig = multi) =>
  buildHead({ route: routes.find((r) => r.id === id)!, routes, site: config, mode, siteUrl: 'https://www.yritys.fi/', basePath: '/' })
const find = (h: ReturnType<typeof buildHead>, key: string, value: string) => h.tags.find((t) => t.attrs[key] === value)

describe('buildHead', () => {
  it('demo: noindex, nofollow, no canonical and no hreflang on every page', () => {
    for (const id of ['home', 'services', 'detail', 'notFound']) {
      const h = head(id, 'demo')
      expect(h.robots).toBe('noindex, nofollow')
      expect(h.canonical).toBeNull()
      expect(h.tags.some((t) => t.attrs.hreflang)).toBe(false)
    }
  })

  it('production: index + canonical on indexable pages, noindex elsewhere', () => {
    expect(head('services', 'production')).toMatchObject({ robots: 'index, follow', canonical: 'https://www.yritys.fi/palvelut' })
    expect(head('home', 'production').canonical).toBe('https://www.yritys.fi/')
    expect(head('thanks', 'production')).toMatchObject({ robots: 'noindex, follow', canonical: null })
    expect(head('notFound', 'production')).toMatchObject({ robots: 'noindex, follow', canonical: null })
  })

  it('production: hreflang alternates incl. x-default for translated pages', () => {
    const alternates = head('services', 'production').tags.filter((t) => t.attrs.hreflang).map((t) => `${t.attrs.hreflang} ${t.attrs.href}`)
    expect(alternates).toEqual(['fi https://www.yritys.fi/palvelut', 'en https://www.yritys.fi/en/services', 'x-default https://www.yritys.fi/palvelut'])
    expect(head('services-en', 'production').lang).toBe('en')
  })

  it('titles, Open Graph and twitter tags', () => {
    const h = head('services', 'demo')
    expect(h.title).toBe(base.seo.titleTemplate.replace('%s', 'Palvelut'))
    expect(find(h, 'property', 'og:url')?.attrs.content).toBe('https://www.yritys.fi/palvelut')
    expect(find(h, 'property', 'og:image')).toBeUndefined()
    expect(find(h, 'name', 'twitter:card')?.attrs.content).toBe('summary')
    const withImage = buildHead({ route: routes[1], routes, site: { ...multi, seo: { ...multi.seo, ogImage: 'images/og.jpg', ogImageAlt: 'Kuva' } }, mode: 'demo', siteUrl: 'https://x.fi/repo/', basePath: '/repo/' })
    expect(find(withImage, 'property', 'og:image')?.attrs.content).toBe('https://x.fi/repo/images/og.jpg')
    expect(find(withImage, 'name', 'twitter:card')?.attrs.content).toBe('summary_large_image')
  })

  it('structured data: breadcrumbs on subpages, page data, and no invented business facts', () => {
    const detail = head('detail', 'demo')
    const json = detail.tags.filter((t) => t.tag === 'script').map((t) => JSON.parse(t.children!))
    expect(json[0]['@type']).toBe('BreadcrumbList')
    expect(json[0].itemListElement.map((i: { name: string }) => i.name)).toEqual(['Etusivu', 'Palvelut', 'A'])
    expect(json[1]).toEqual({ '@type': 'Service', url: 'https://www.yritys.fi/palvelut/a' })
    // The starter has no verified business facts → no LocalBusiness on the home page.
    expect(head('home', 'demo').tags.some((t) => t.tag === 'script')).toBe(false)
  })

  it('escapes attribute values and script content in the serialised HTML', () => {
    const html = renderHeadTags(head('home', 'demo'))
    expect(html).toContain('content="Kuvaus &quot;lainaus&quot; &amp; &lt;tagi&gt;"')
    expect(html).toContain('data-head')
  })
})

describe('businessJsonLd', () => {
  it('only emits verified, non-empty fields', () => {
    expect(businessJsonLd(base, 'https://x.fi/')).toBeNull()
    const verified: SiteConfig = {
      ...base,
      name: 'Yritys',
      business: {
        ...base.business,
        legalName: 'Yritys Oy',
        businessId: '1234567-8',
        phone: '040 123 4567',
        email: '',
        areaServed: [],
        sameAs: [],
        address: { street: '', postalCode: '', city: 'Joensuu', country: 'FI' },
      },
    }
    const data = businessJsonLd(verified, 'https://x.fi/')!
    expect(data).toMatchObject({ name: 'Yritys Oy', telephone: '+358401234567', identifier: { value: '1234567-8' } })
    expect(data).not.toHaveProperty('address') // no street → no address claim
    expect(data).not.toHaveProperty('email')
    expect(JSON.stringify(data)).not.toMatch(/rating|review/i)
  })
})

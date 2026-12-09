import { describe, expect, it } from 'vitest'
import type { SiteConfig } from '../../../site.config'
import { privacyRouteFor, type RouteDef } from '../routing/routes'
import { fieldNames, privacyNotice, TURNSTILE_PRIVACY_ADDENDUM, type PrivacyFacts, type PrivacyNoticeContent } from './notice'

const site: Pick<SiteConfig, 'name' | 'business' | 'privacy'> = {
  name: 'Testifiksaamo',
  business: {
    legalName: 'Testifiksaamo Oy',
    businessId: '1234567-8',
    phone: '040 123 4567',
    email: 'info@example.com',
    address: { street: 'Testikatu 1', postalCode: '80100', city: 'Joensuu', country: 'FI' },
    areaServed: [],
    sameAs: [],
    schemaType: 'LocalBusiness',
  },
  privacy: { updated: '2026-12-03', retention: {}, embeds: [] },
}

const facts = (over: Partial<PrivacyFacts> = {}): PrivacyFacts => ({
  locale: 'fi',
  site,
  formDelivery: 'apps-script',
  formFields: ['Nimi', 'Sähköposti', 'Viesti'],
  analytics: false,
  ...over,
})

/** All text of the notice, links included, for content assertions. */
const text = (n: PrivacyNoticeContent) =>
  [n.title, n.intro, n.updated, ...n.sections.flatMap((s) => [s.heading, ...s.blocks.flatMap((b) => (b.type === 'p' ? [b.content] : b.items))])]
    .flat(2)
    .map((part) => (typeof part === 'string' ? part : `${part.text} <${part.href}>`))
    .join('\n')

describe('privacy notice', () => {
  it('live form: lists the collected fields, Google, Cloudflare and the mandatory Turnstile addendum', () => {
    const t = text(privacyNotice(facts()))
    expect(t).toContain('Testifiksaamo Oy (Y-tunnus 1234567-8)')
    expect(t).toContain('nimi, sähköposti ja viesti')
    expect(t).toContain('Google Apps Script')
    expect(t).toContain('Cloudflare (Turnstile)')
    expect(t).toContain(TURNSTILE_PRIVACY_ADDENDUM)
    expect(t).toContain('tietosuojavaltuutetun toimistolle')
    expect(t).toContain('Päivitetty 3.12.2026.')
  })

  it('demo: says the form sends nothing and names no form processor', () => {
    const t = text(privacyNotice(facts({ formDelivery: 'demo' })))
    expect(t).toContain('ei lähetä eikä tallenna')
    expect(t).not.toMatch(/Apps Script|Turnstile|Cloudflare/)
    expect(t).not.toMatch(/konseptidemo/i) // the demo notice belongs to the footer only
  })

  it('disabled production form and sites without a form', () => {
    expect(text(privacyNotice(facts({ formDelivery: 'disabled' })))).toContain('ei ole käytössä')
    const none = text(privacyNotice(facts({ formDelivery: 'none' })))
    expect(none).not.toMatch(/lomake/i)
    expect(none).toContain('GitHub Pages')
  })

  it('analytics and embeds appear only when the build has them', () => {
    expect(text(privacyNotice(facts()))).not.toMatch(/Analytics|suostumu/)
    expect(text(privacyNotice(facts()))).toContain('ei itse käytä evästeitä')
    const t = text(privacyNotice(facts({ analytics: true, site: { ...site, privacy: { ...site.privacy, embeds: ['google-maps'] } } })))
    expect(t).toContain('Google Analytics')
    expect(t).toContain('a alakohta')
    expect(t).toContain('Google Maps')
    expect(t).not.toContain('ei itse käytä evästeitä')
  })

  it("uses the customer's own retention sentence when given", () => {
    const t = text(privacyNotice(facts({ site: { ...site, privacy: { ...site.privacy, retention: { fi: 'Viestit poistetaan 12 kuukauden kuluttua.' } } } })))
    expect(t).toContain('Viestit poistetaan 12 kuukauden kuluttua.')
  })

  it('English version mirrors the Finnish one', () => {
    const fi = privacyNotice(facts())
    const en = privacyNotice(facts({ locale: 'en' }))
    expect(en.sections.map((s) => s.blocks.length)).toEqual(fi.sections.map((s) => s.blocks.length))
    expect(text(en)).toContain('Updated 3 December 2026.')
    expect(text(en)).toContain(TURNSTILE_PRIVACY_ADDENDUM)
  })

  it('cleans field labels', () => {
    expect(fieldNames(['Nimi *', 'Sähköposti:', 'Nimi', ' '])).toEqual(['nimi', 'sähköposti'])
  })

  it('finds the privacy route of a locale, falling back to the default locale', () => {
    const routes: RouteDef[] = [
      { id: 'home', path: '/', title: 'a', description: 'b' },
      { id: 'privacy', path: '/tietosuojaseloste', translationKey: 'privacy', title: 'Tietosuojaseloste', description: 'c' },
    ]
    expect(privacyRouteFor(routes, 'fi', { defaultLocale: 'fi' })?.path).toBe('/tietosuojaseloste')
    expect(privacyRouteFor(routes, 'en', { defaultLocale: 'fi' })?.path).toBe('/tietosuojaseloste')
    expect(privacyRouteFor(routes.slice(0, 1), 'fi', { defaultLocale: 'fi' })).toBeNull()
  })
})

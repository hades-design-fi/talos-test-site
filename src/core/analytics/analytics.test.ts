import { describe, expect, it, vi } from 'vitest'
import { site, type SiteConfig } from '../../../site.config'
import { bookingStatusFor, paymentsStatusFor } from '../integrations'
import { mailtoHref, telHref, absoluteUrl } from '../runtime'
import { analyticsAllowed, analyticsConfigured, track } from './index'
import { sanitizeParams } from './sanitize'

describe('analytics gate', () => {
  it('sends only in production, with the add-on selected, an ID configured and consent granted', () => {
    const ok = { mode: 'production' as const, selected: true, measurementId: 'G-1', consent: 'granted' as const }
    expect(analyticsAllowed(ok)).toBe(true)
    expect(analyticsAllowed({ ...ok, mode: 'demo' })).toBe(false)
    expect(analyticsAllowed({ ...ok, selected: false })).toBe(false)
    expect(analyticsAllowed({ ...ok, measurementId: '' })).toBe(false)
    expect(analyticsAllowed({ ...ok, consent: 'unknown' })).toBe(false)
    expect(analyticsAllowed({ ...ok, consent: 'denied' })).toBe(false)
  })

  it('is off in the starter build and track() is a safe no-op', () => {
    expect(analyticsConfigured).toBe(false)
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => {})
    expect(() => track('cta_click', { location: 'hero' })).not.toThrow()
    debug.mockRestore()
  })

  it('strips personal data from event parameters', () => {
    expect(
      sanitizeParams({ location: 'hero', email: 'a@b.fi', nimi: 'Testi', label: 'soita 040 123 4567', other: 'x'.repeat(150), fields: 3, ok: true }),
    ).toEqual({ location: 'hero', other: 'x'.repeat(100), fields: 3, ok: true })
  })
})

describe('Zeus integrations', () => {
  // Explicit configuration: independent of the add-ons selected in the project's site.config.ts.
  const none: SiteConfig['integrations'] = {
    analytics: { selected: false, provider: 'ga4' },
    booking: { selected: false, platformUrl: '' },
    payments: { selected: false, provider: '' },
  }
  const plain: SiteConfig = { ...site, integrations: none }
  const zeus = (patch: Partial<SiteConfig['integrations']>): SiteConfig => ({ ...site, package: 'zeus', integrations: { ...none, ...patch } })

  it('are off unless selected, and only a demonstration in demo mode', () => {
    expect(bookingStatusFor(plain, 'production')).toBe('off')
    expect(paymentsStatusFor(plain, 'production')).toBe('off')
    expect(bookingStatusFor(zeus({ booking: { selected: true, platformUrl: 'https://varaus.example' } }), 'demo')).toBe('demo')
    expect(paymentsStatusFor(zeus({ payments: { selected: true, provider: 'x' } }), 'demo')).toBe('demo')
  })

  it('go live only in production with the booking platform configured', () => {
    expect(bookingStatusFor(zeus({ booking: { selected: true, platformUrl: '' } }), 'production')).toBe('off')
    expect(bookingStatusFor(zeus({ booking: { selected: true, platformUrl: 'https://varaus.example' } }), 'production')).toBe('live')
    expect(paymentsStatusFor(zeus({ payments: { selected: true, provider: 'x' } }), 'production')).toBe('off')
    expect(
      paymentsStatusFor(zeus({ booking: { selected: true, platformUrl: 'https://varaus.example' }, payments: { selected: true, provider: 'x' } }), 'production'),
    ).toBe('live')
  })
})

describe('runtime helpers', () => {
  it('builds tel:, mailto: and absolute URLs', () => {
    expect(telHref('040 123 4567')).toBe('tel:+358401234567')
    expect(telHref('+358 (0)40-123 4567')).toBe('tel:+358401234567')
    expect(telHref('')).toBe('')
    expect(telHref('00358 40 123')).toBe('tel:+35840123')
    expect(mailtoHref(' a@b.fi ')).toBe('mailto:a@b.fi')
    expect(absoluteUrl('/palvelut', 'https://x.fi/repo/')).toBe('https://x.fi/repo/palvelut')
    expect(absoluteUrl('/', 'https://x.fi/')).toBe('https://x.fi/')
  })
})

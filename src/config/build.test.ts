import { describe, expect, it } from 'vitest'
import { site } from '../../site.config'
import { defineConstants, homePaths, normalizeBase, resolveBuild } from './build'

describe('resolveBuild', () => {
  it('defaults to a demo build under /<repository>/ with every integration value dropped', () => {
    const b = resolveBuild({ SITE_MODE: 'demo', FORM_ENDPOINT: 'https://script.google.com/x', TURNSTILE_SITE_KEY: 'k', ANALYTICS_ID: 'G-1' })
    expect(b.mode).toBe('demo')
    expect(b.basePath).toBe(`/${site.deployment.repository}/`)
    expect(b.siteUrl.endsWith(b.basePath)).toBe(true)
    expect(b.cname).toBeNull()
    expect([b.formEndpoint, b.turnstileSiteKey, b.analyticsId]).toEqual(['', '', ''])
  })

  it('uses SITE_URL for the demo URL and base path (as the deploy workflow does)', () => {
    const b = resolveBuild({ SITE_MODE: 'demo', SITE_URL: 'https://owner.github.io/asiakas-demo/' })
    expect(b.siteUrl).toBe('https://owner.github.io/asiakas-demo/')
    expect(b.basePath).toBe('/asiakas-demo/')
  })

  it('requires an authorised production URL for production mode', () => {
    expect(() => resolveBuild({ SITE_MODE: 'production', SITE_URL: '' })).toThrow(/productionUrl/)
    expect(() => resolveBuild({ SITE_MODE: 'production', SITE_URL: 'not a url' })).toThrow(/absolute/)
  })

  it('serves production from the domain root with a CNAME and passes integration values through', () => {
    const b = resolveBuild({ SITE_MODE: 'production', SITE_URL: 'https://www.yritys.fi', FORM_ENDPOINT: ' https://script.google.com/x ', TURNSTILE_SITE_KEY: 'k' })
    expect(b).toMatchObject({ mode: 'production', basePath: '/', siteUrl: 'https://www.yritys.fi/', cname: 'www.yritys.fi', formEndpoint: 'https://script.google.com/x', turnstileSiteKey: 'k' })
    // Analytics stays empty unless the Zeus add-on is selected in site.config.ts.
    expect(resolveBuild({ SITE_MODE: 'production', SITE_URL: 'https://www.yritys.fi', ANALYTICS_ID: 'G-1' }).analyticsId).toBe(site.integrations.analytics.selected ? 'G-1' : '')
  })

  it('never writes a CNAME for github.io production URLs', () => {
    const b = resolveBuild({ SITE_MODE: 'production', SITE_URL: 'https://owner.github.io/repo/' })
    expect(b.cname).toBeNull()
    expect(b.basePath).toBe('/repo/')
  })

  it('rejects unknown modes', () => {
    expect(() => resolveBuild({ SITE_MODE: 'staging' })).toThrow(/Invalid site mode/)
  })

  it('normalises base paths and exposes JSON constants', () => {
    expect(normalizeBase('repo')).toBe('/repo/')
    expect(normalizeBase('//repo//')).toBe('/repo/')
    expect(normalizeBase('/')).toBe('/')
    expect(defineConstants(resolveBuild({ SITE_MODE: 'demo' })).__SITE_MODE__).toBe('"demo"')
    expect(homePaths()[0]).toBe('/')
  })
})

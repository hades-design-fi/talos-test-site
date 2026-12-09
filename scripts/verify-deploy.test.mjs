import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { site } from '../site.config.ts'
import { resolveBuild } from '../src/config/build.ts'
import { verifyDeploy } from './verify-deploy.mjs'

const tmp = mkdtempSync(path.join(os.tmpdir(), 'starter-verify-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

let n = 0
function dist(files) {
  const dir = path.join(tmp, `d${n++}`)
  mkdirSync(dir)
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), content)
  }
  return dir
}
const footer = '<footer><a href="/tietosuojaseloste" data-privacy-link="">Tietosuojaseloste</a><p data-demo-notice="">Konseptidemo</p></footer>'
const prodFooter = '<footer><a href="/tietosuojaseloste" data-privacy-link="">Tietosuojaseloste</a></footer>'
const notice = (attrs = '') => `<div data-privacy-notice=""${attrs}><p>Seloste</p></div>`
const page = ({ robots = 'noindex, nofollow', body = footer } = {}) =>
  `<!doctype html><html lang="fi"><head><meta name="robots" content="${robots}" data-head /></head><body><h1>Otsikko</h1>${body}</body></html>`

const none = { analytics: { selected: false, provider: 'ga4' }, booking: { selected: false, platformUrl: '' }, payments: { selected: false, provider: '' } }
const customer = { ...site, name: 'Testi Oy', package: 'apollo', locales: ['fi'], integrations: none, deployment: { repository: 'testi-demo', githubOwner: 'tili', productionUrl: '' } }
const demoBuild = resolveBuild({ SITE_MODE: 'demo', SITE_URL: 'https://tili.github.io/testi-demo/' })

describe('verify-deploy', () => {
  it('blocks deploying the starter itself', () => {
    // Built explicitly: in a customer project site.config.ts no longer has the starter defaults.
    const starter = { ...site, name: 'Hades Starter', deployment: { ...site.deployment, repository: 'hades-design-starter' } }
    const { errors } = verifyDeploy({ site: starter, packageName: 'hades-design-starter', build: demoBuild, dir: dist({ 'index.html': page() }) })
    expect(errors.join('\n')).toMatch(/starter itself[\s\S]*name is still the starter default/)
  })

  it('passes a configured demo project deployed to its own repository', () => {
    const dir = dist({ 'index.html': page(), 'tietosuojaseloste.html': page({ body: notice() + footer }), '404.html': page() })
    const result = verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir, env: { GITHUB_REPOSITORY: 'tili/testi-demo' } })
    expect(result.errors).toEqual([])
  })

  it('blocks the wrong repository or owner, the example interface, placeholders and missing demo safeguards', () => {
    const dir = dist({
      'index.html': page({ body: '<div data-starter-example=""><p>TODO teksti</p></div><footer></footer>' }),
      'a.html': page({ robots: 'index, follow' }),
      CNAME: 'www.yritys.fi',
    })
    const { errors } = verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir, env: { GITHUB_REPOSITORY: 'toinen/muu-repo' } })
    const text = errors.join('\n')
    expect(text).toMatch(/Repository mismatch/)
    expect(text).toMatch(/Owner mismatch/)
    expect(text).toMatch(/test interface/)
    expect(text).toMatch(/TODO placeholder/)
    expect(text).toMatch(/a.html: demo page without noindex/)
    expect(text).toMatch(/Konseptidemo/)
    expect(text).toMatch(/CNAME/)
  })

  it('blocks local http builds and Zeus add-ons on other packages', () => {
    const local = resolveBuild({ SITE_MODE: 'demo', SITE_URL: 'http://127.0.0.1:4351/testi-demo/' })
    const apollo = { ...customer, integrations: { ...customer.integrations, analytics: { selected: true, provider: 'ga4' } } }
    const { errors } = verifyDeploy({ site: apollo, packageName: 'testi-demo', build: local, dir: dist({ 'index.html': page() }) })
    expect(errors.join('\n')).toMatch(/not https[\s\S]*Zeus add-ons/)
  })

  it('production: requires the authorised URL, indexing, sitemap, CNAME, no demo notice and a connected form', () => {
    const prod = { ...customer, mode: 'production', deployment: { ...customer.deployment, productionUrl: 'https://www.testi.fi/' } }
    const build = resolveBuild({ SITE_MODE: 'production', SITE_URL: 'https://www.testi.fi/' })
    const bad = dist({ 'index.html': page({ body: '<form data-form="contact" data-form-transport="disabled"></form><p>Konseptidemo</p>' }) })
    const text = verifyDeploy({ site: prod, packageName: 'testi-demo', build, dir: bad }).errors.join('\n')
    expect(text).toMatch(/contains "Konseptidemo"[\s\S]*not indexable[\s\S]*no sitemap[\s\S]*CNAME[\s\S]*not connected/)

    const good = dist({
      'index.html': page({ robots: 'index, follow', body: prodFooter }),
      'tietosuojaseloste.html': page({ robots: 'index, follow', body: notice() + prodFooter }),
      'sitemap.xml': '<urlset/>',
      CNAME: 'www.testi.fi\n',
    })
    const ok = verifyDeploy({ site: prod, packageName: 'testi-demo', build, dir: good })
    expect(ok.errors).toEqual([])
    expect(ok.warnings.join()).toMatch(/privacy.retention is empty/)
    const decided = { ...prod, privacy: { ...prod.privacy, retention: { fi: 'Viestit poistetaan vuoden kuluttua.' } } }
    expect(verifyDeploy({ site: decided, packageName: 'testi-demo', build, dir: good }).warnings).toEqual([])

    const example = { ...prod, deployment: { ...prod.deployment, productionUrl: 'https://www.example.com/' } }
    const exampleBuild = resolveBuild({ SITE_MODE: 'production', SITE_URL: 'https://www.example.com/' })
    expect(verifyDeploy({ site: example, packageName: 'testi-demo', build: exampleBuild, dir: good }).errors.join()).toMatch(/example domain/)
  })

  it('requires a privacy notice, a footer link to it on every page and a description of the forms', () => {
    const missing = verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir: dist({ 'index.html': page() }) }).errors.join('\n')
    expect(missing).toMatch(/No privacy notice/)

    const unlinked = dist({ 'index.html': page({ body: '<footer><p data-demo-notice="">Konseptidemo</p></footer>' }), 'tietosuojaseloste.html': page({ body: notice() + footer }) })
    expect(verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir: unlinked }).errors.join()).toMatch(/No link to the privacy notice on index.html/)

    const withForm = { 'index.html': page({ body: '<form data-form="contact" data-form-transport="demo"></form>' + footer }) }
    const undescribed = dist({ ...withForm, 'tietosuojaseloste.html': page({ body: notice() + footer }) })
    expect(verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir: undescribed }).errors.join()).toMatch(/does not describe it/)
    const described = dist({ ...withForm, 'tietosuojaseloste.html': page({ body: notice(' data-privacy-form="demo"') + footer }) })
    expect(verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir: described }).errors).toEqual([])
  })

  it('warns about a leftover reCAPTCHA variable', () => {
    const dir = dist({ 'index.html': page(), 'tietosuojaseloste.html': page({ body: notice() + footer }) })
    const { warnings } = verifyDeploy({ site: customer, packageName: 'testi-demo', build: demoBuild, dir, env: { RECAPTCHA_SITE_KEY: 'k' } })
    expect(warnings.join()).toMatch(/TURNSTILE_SITE_KEY/)
  })
})

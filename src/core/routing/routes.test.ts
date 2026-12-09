import { describe, expect, it } from 'vitest'
import type { SiteConfig } from '../../../site.config'
import { site } from '../../../site.config'
import { routes } from '../../routes'
import { pages } from '../../app/pages'
import {
  alternatesOf,
  ancestorsOf,
  defineRoutes,
  matchRoute,
  navItems,
  normalizePath,
  notFoundRoute,
  pageRoutes,
  stripBase,
  validateRoutes,
  type RouteDef,
} from './routes'

const mono: Pick<SiteConfig, 'defaultLocale' | 'locales'> = { defaultLocale: 'fi', locales: ['fi'] }
const multi: Pick<SiteConfig, 'defaultLocale' | 'locales'> = { defaultLocale: 'fi', locales: ['fi', 'en'] }
const nf: RouteDef = { id: 'notFound', path: '/404', kind: 'notFound', title: 'Ei löytynyt', description: 'x' }
const home: RouteDef = { id: 'home', path: '/', title: 'Etusivu', description: 'd', nav: { label: 'Etusivu', order: 0 }, translationKey: 'home' }

describe('route registry validation', () => {
  it('accepts a minimal valid registry', () => {
    expect(validateRoutes([home, nf], mono)).toEqual([])
  })

  it('reports every problem at once', () => {
    const problems = validateRoutes(
      [
        { ...home, nav: { label: 'Koti', order: 5 } },
        { id: 'a', path: '/Palvelut/', title: 'A', description: 'a', nav: { label: 'A', order: 1 } },
        { id: 'a', path: '/a', title: 'A', description: '' },
        { id: 'en', path: '/services', locale: 'en', title: 'B', description: 'b' },
      ],
      mono,
    )
    const text = problems.join('\n')
    expect(text).toMatch(/must be lowercase/)
    expect(text).toMatch(/duplicate id/)
    expect(text).toMatch(/empty description/)
    expect(text).toMatch(/title duplicates/)
    expect(text).toMatch(/not in site.locales/)
    expect(text).toMatch(/exactly one route must have kind "notFound"/)
    expect(text).toMatch(/home page must be the first main navigation item/)
    expect(text).toMatch(/"Etusivu"/)
  })

  it('enforces locale prefixes and a home page per locale', () => {
    const problems = validateRoutes([home, nf, { id: 'x', path: '/services', locale: 'en', title: 'X', description: 'x' }], multi)
    expect(problems.join('\n')).toMatch(/en routes must live under "\/en"/)
    expect(problems.join('\n')).toMatch(/locale "en" has no home route/)
  })

  it('defineRoutes throws on an invalid registry', () => {
    expect(() => defineRoutes([home], mono)).toThrow(/Invalid route registry/)
  })

  it('an inline registry works with every helper (type-level regression test, checked by tsc)', () => {
    const inline = defineRoutes(
      [
        { id: 'home', path: '/', title: 'Koti', description: 'k', nav: { label: 'Etusivu', order: 0 } },
        { id: 'a', path: '/a', title: 'A', description: 'a', nav: { label: 'A', order: 1 }, jsonLd: ({ url }) => [{ url }] },
        { id: 'notFound', path: '/404', kind: 'notFound', title: 'Ei löytynyt', description: 'n' },
      ],
      mono,
    )
    const a = matchRoute(inline, '/a')!
    expect(alternatesOf(inline, a, mono)).toEqual([a])
    expect(ancestorsOf(inline, a, site).map((r) => r.id)).toEqual(['home'])
    expect(navItems(inline, 'fi', site).map((i) => i.label)).toEqual(['Etusivu', 'A'])
    expect(a.nav?.label).toBe('A')
  })
})

describe('route helpers', () => {
  const registry: RouteDef[] = [
    home,
    { id: 'services', path: '/palvelut', title: 'P', description: 'p', nav: { label: 'Palvelut', order: 10 }, translationKey: 'services' },
    { id: 'detail', path: '/palvelut/a', title: 'A', description: 'a' },
    { id: 'home-en', path: '/en', locale: 'en', title: 'Home', description: 'h', nav: { label: 'Home', order: 0 }, translationKey: 'home' },
    { id: 'services-en', path: '/en/services', locale: 'en', title: 'S', description: 's', translationKey: 'services' },
    { id: 'single', path: '/yksi', title: 'Y', description: 'y', sections: [{ id: 'osio', label: 'Osio', nav: true }], nav: { label: 'Yksi', order: 20 } },
    nf,
  ]

  it('normalises paths and strips the base path (case-sensitive like GitHub Pages)', () => {
    expect(normalizePath('/palvelut/?q=1#x')).toBe('/palvelut')
    expect(normalizePath('')).toBe('/')
    expect(stripBase('/repo/palvelut', '/repo/')).toBe('/palvelut')
    expect(stripBase('/repo', '/repo/')).toBe('/')
    expect(matchRoute(registry, '/palvelut/')?.id).toBe('services')
    expect(matchRoute(registry, '/Palvelut')).toBeNull()
    expect(matchRoute(registry, '/404')).toBeNull()
  })

  it('builds the main navigation per locale with sections after their page', () => {
    expect(navItems(registry, 'fi', site).map((i) => i.to)).toEqual(['/', '/palvelut', '/yksi', '/yksi#osio'])
    expect(navItems(registry, 'en', site).map((i) => i.label)).toEqual(['Home'])
  })

  it('finds language versions and breadcrumb ancestors', () => {
    expect(alternatesOf(registry, registry[1], multi).map((r) => r.path)).toEqual(['/palvelut', '/en/services'])
    expect(alternatesOf(registry, registry[2], multi).map((r) => r.path)).toEqual(['/palvelut/a'])
    expect(ancestorsOf(registry, registry[2], site).map((r) => r.id)).toEqual(['home', 'services'])
    expect(ancestorsOf(registry, registry[4], site).map((r) => r.id)).toEqual(['home-en'])
    expect(pageRoutes(registry)).toHaveLength(6)
    expect(notFoundRoute(registry).id).toBe('notFound')
  })
})

describe('project registry (src/routes.ts + src/app/pages.ts)', () => {
  it('is valid and every page route has a component', () => {
    expect(validateRoutes(routes, site)).toEqual([])
    for (const route of pageRoutes(routes)) expect(pages[route.id], route.id).toBeTypeOf('function')
  })
})

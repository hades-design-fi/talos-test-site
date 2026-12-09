/**
 * PROJECT ROUTE REGISTRY – the single source of truth for every URL (see RouteDef in
 * src/core/routing/routes.ts). Router, prerendering, <head> metadata, sitemap, hreflang, main
 * navigation and the generic tests all read it. Keep it pure data: no React imports and nothing
 * that uses build constants (core/runtime) – Playwright and Node load this file too. Pure helpers
 * such as core/seo/jsonld and core/urls are fine (registry-purity.test.ts checks this).
 *
 * STARTER: uses the example routes of the neutral test interface. Replace them with the
 * customer's researched information architecture:
 *
 *   export const routes = defineRoutes([
 *     { id: 'home', path: '/', title: '…', description: '…', nav: { label: 'Etusivu', order: 0 } },
 *     { id: 'services', path: '/palvelut', title: '…', description: '…', nav: { label: 'Palvelut', order: 10 } },
 *     { id: 'notFound', path: '/404', kind: 'notFound', title: 'Sivua ei löytynyt', description: '…' },
 *   ], site)
 *
 * Hermes: one page route ("/") with sections ({ id, label, nav: true }) + the 404 route
 * (+ technical/legal routes if needed). Apollo/Zeus: one route per page.
 */
import { site } from '../site.config'
import { defineRoutes } from './core/routing/routes'
import { exampleRoutes } from './examples/routes'

export const routes = defineRoutes(exampleRoutes, site)

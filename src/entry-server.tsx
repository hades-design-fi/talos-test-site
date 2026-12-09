/**
 * Prerender entry – built by scripts/build.mjs as a production SSR bundle and used only at build
 * time by scripts/prerender.mjs. Never shipped to the browser. Because it is built with the same
 * Vite config as the client, the mode, URL and constants always match the client bundle.
 */
import { StrictMode } from 'react'
import { prerenderToNodeStream } from 'react-dom/static'
import { StaticRouter } from 'react-router'
import { site } from '../site.config'
import { App } from './app/App'
import { routes } from './routes'
import { buildHead, renderHeadTags } from './core/seo/head'
import { BASE_PATH, SITE_MODE, SITE_URL } from './core/runtime'
import { alternatesOf, isIndexable, notFoundRoute, pageRoutes, routeLocale, type RouteDef } from './core/routing/routes'

export const build = { mode: SITE_MODE, siteUrl: SITE_URL, basePath: BASE_PATH }
export { routes, site, isIndexable, notFoundRoute, pageRoutes, alternatesOf, routeLocale }

/** A path no route matches – renders the 404 page for dist/404.html. */
export const NOT_FOUND_PATH = '/__not-found__'

/**
 * Render a route path (without base path) to HTML. prerenderToNodeStream waits for all Suspense
 * boundaries, so React.lazy pages are prerendered completely.
 */
export async function render(path: string): Promise<string> {
  const basename = BASE_PATH.replace(/\/$/, '') || '/'
  const location = `${basename === '/' ? '' : basename}${path}`
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter location={location} basename={basename}>
        <App />
      </StaticRouter>
    </StrictMode>,
  )
  const chunks: Buffer[] = []
  for await (const chunk of prelude) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}

/** <head> tags and <html lang> of a route. */
export function headFor(route: RouteDef): { html: string; lang: string; robots: string; canonical: string | null } {
  const head = buildHead({ route, routes, site, mode: SITE_MODE, siteUrl: SITE_URL, basePath: BASE_PATH })
  return { html: renderHeadTags(head), lang: head.lang, robots: head.robots, canonical: head.canonical }
}

import { useEffect, useRef } from 'react'
import { routes } from '../../routes'
import { useCurrentRoute } from '../routing/hooks'
import { BASE_PATH, SITE_MODE, SITE_URL, site } from '../runtime'
import { buildHead } from './head'

/**
 * Keeps <title>, <html lang> and the route's head tags (description, robots, canonical, Open
 * Graph, hreflang, JSON-LD) in sync on client-side navigation. The prerendered HTML already
 * contains the same tags (same builder), so crawlers and link previews never depend on this.
 */
export function HeadManager() {
  const route = useCurrentRoute()
  const first = useRef(true)

  useEffect(() => {
    const prerendered = first.current && document.head.querySelector('meta[name="description"][data-head]')
    first.current = false
    if (prerendered) return
    const head = buildHead({ route, routes, site, mode: SITE_MODE, siteUrl: SITE_URL, basePath: BASE_PATH })
    document.title = head.title
    document.documentElement.lang = head.lang
    document.head.querySelectorAll('[data-head]').forEach((el) => el.remove())
    for (const tag of head.tags) {
      const el = document.createElement(tag.tag)
      for (const [name, value] of Object.entries(tag.attrs)) el.setAttribute(name, value)
      el.setAttribute('data-head', '')
      if (tag.children) el.textContent = tag.children
      document.head.appendChild(el)
    }
  }, [route])

  return null
}

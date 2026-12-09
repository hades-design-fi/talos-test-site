/**
 * React hooks bound to the project's route registry (src/routes.ts).
 */
import { useLocation } from 'react-router'
import { routes } from '../../routes'
import { LOCALE_META, type LocaleCode } from '../i18n/locales'
import { strings, type StringKey } from '../i18n/strings'
import { site } from '../runtime'
import { alternatesOf, homePathFor, matchRoute, navItems, notFoundRoute, privacyRouteFor, routeLocale, type NavItem, type RouteDef } from './routes'

/** The route of the current URL, or the 404 route for unknown URLs. */
export function useCurrentRoute(): RouteDef {
  const { pathname } = useLocation()
  return matchRoute(routes, pathname) ?? notFoundRoute(routes)
}

/**
 * Locale of the current page. Unknown URLs use the default locale, because GitHub Pages serves a
 * single 404.html for every language and the hydrated page must match it.
 */
export function useLocale(): LocaleCode {
  return routeLocale(useCurrentRoute(), site)
}

/** A core UI string in the current locale. */
export function useStrings(): (key: StringKey) => string {
  const locale = useLocale()
  return (key) => strings[key][locale]
}

export function useHomePath(): string {
  return homePathFor(useLocale(), site)
}

/** The privacy notice page of the current locale (for the footer link), or null if none exists. */
export function usePrivacyRoute(): RouteDef | null {
  return privacyRouteFor(routes, useLocale(), site)
}

/** Main navigation items of the current locale – the home page first ("Etusivu"). */
export function useMainNav(): NavItem[] {
  return navItems(routes, useLocale(), site)
}

/** Language versions of the current page, for a language switcher (Zeus multilingual add-on). */
export function useAlternateLocales(): Array<{ locale: LocaleCode; path: string; label: string; current: boolean }> {
  const route = useCurrentRoute()
  const current = routeLocale(route, site)
  const versions = route.kind === 'notFound' ? [] : alternatesOf(routes, route, site)
  return site.locales.map((locale) => {
    const match = versions.find((r) => routeLocale(r, site) === locale)
    return { locale, path: match?.path ?? homePathFor(locale, site), label: LOCALE_META[locale].label, current: locale === current }
  })
}

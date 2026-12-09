/**
 * STARTER TEST INTERFACE – a deliberately plain layout (system font, greyscale) that exercises the
 * technical primitives. It is NOT a design to adapt: every customer gets an original header,
 * navigation and footer. Delete src/examples when the real design starts.
 *
 * TALOS test site: this former Starter test interface is adopted as the site frame on purpose (no
 * customer design needed), so it no longer carries the starter-example deploy marker.
 */
import { useRef } from 'react'
import { Link, Outlet, useLocation } from 'react-router'
import { Main, SkipLink } from '../core/a11y/landmarks'
import { track } from '../core/analytics'
import { DemoNotice } from '../core/demo/DemoNotice'
import { PrivacyLink } from '../core/privacy/PrivacyNotice'
import { useGsapEffect } from '../core/motion/gsap'
import { useAlternateLocales, useLocale, useMainNav } from '../core/routing/hooks'
import { HomeLink, NavItemLink } from '../core/routing/links'
import { useDisclosure } from '../core/routing/useDisclosure'
import { useStickyHeaderOffset } from '../core/routing/useStickyHeaderOffset'
import { site } from '../core/runtime'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `block rounded px-3 py-2 underline-offset-4 hover:underline ${isActive ? 'font-semibold underline' : ''}`

export function ExampleLayout() {
  const header = useRef<HTMLElement>(null)
  useStickyHeaderOffset(header)
  const nav = useMainNav()
  const menu = useDisclosure()
  const locale = useLocale()
  const languages = useAlternateLocales()
  const fi = locale === 'fi'
  const { pathname } = useLocation()

  // One invisible ScrollTrigger per page, as in real designs with scroll animations, so the
  // generic routing tests cover ScrollManager together with ScrollTrigger.refresh().
  useGsapEffect(
    ({ ScrollTrigger }) => {
      ScrollTrigger.create({ trigger: '#main', start: 'top center', toggleClass: 'example-in-view' })
    },
    [pathname],
  )

  return (
    <div className="min-h-screen bg-white font-sans text-neutral-900">
      <SkipLink />
      <header ref={header} className="sticky top-0 z-40 border-b border-neutral-300 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <HomeLink className="rounded px-1 py-2 font-semibold">{site.name}</HomeLink>
          <nav aria-label={fi ? 'Päävalikko' : 'Main navigation'} data-nav="main" className="hidden md:block">
            <ul className="flex flex-wrap items-center gap-1">
              {nav.map((item) => (
                <li key={item.to}>
                  <NavItemLink item={item} className={navClass} />
                </li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2">
            {languages.length > 1 && (
              <ul className="flex gap-1" aria-label={fi ? 'Kieli' : 'Language'}>
                {languages.map((l) => (
                  <li key={l.locale}>
                    <Link
                      to={l.path}
                      lang={l.locale}
                      hrefLang={l.locale}
                      aria-current={l.current ? 'true' : undefined}
                      className={`block rounded px-2 py-2 text-sm ${l.current ? 'font-semibold underline' : ''}`}
                      onClick={() => track('language_switch', { to: l.locale })}
                    >
                      {l.locale.toUpperCase()}
                      <span className="sr-only"> – {l.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <button {...menu.buttonProps} className="rounded border border-neutral-400 px-3 py-2 md:hidden">
              {menu.open ? (fi ? 'Sulje valikko' : 'Close menu') : fi ? 'Valikko' : 'Menu'}
            </button>
          </div>
        </div>
        <nav {...menu.panelProps} aria-label={fi ? 'Mobiilivalikko' : 'Mobile navigation'} data-nav="mobile" className="border-t border-neutral-300 md:hidden">
          <ul className="mx-auto max-w-5xl px-4 py-2">
            {nav.map((item) => (
              <li key={item.to}>
                <NavItemLink item={item} className={navClass} />
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <Main className="mx-auto max-w-5xl px-4 pb-24 sm:px-6">
        <Outlet />
      </Main>
      <footer className="border-t border-neutral-300 bg-neutral-100">
        <div className="mx-auto max-w-5xl space-y-2 px-4 py-8 text-sm text-neutral-700 sm:px-6">
          <p>{site.name}</p>
          <p>
            <PrivacyLink className="underline underline-offset-4" />
          </p>
          <DemoNotice className="block">{fi ? '– tekninen testinäkymä, ei virallinen verkkosivusto.' : '– technical test view, not an official website.'}</DemoNotice>
        </div>
      </footer>
    </div>
  )
}

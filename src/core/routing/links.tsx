/**
 * Unstyled link primitives that carry the routing behaviour. The visual navigation (header,
 * menus, footer) is designed per customer and built from these.
 *
 * Test hooks (used by the generic Playwright suite): data-home-link, data-nav-link,
 * data-section-link. Keep them when restyling.
 */
import type { ComponentProps, ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import { site } from '../runtime'
import { useHomePath, useStrings } from './hooks'
import type { NavItem } from './routes'

type LinkProps = Omit<ComponentProps<typeof Link>, 'to'>
type NavLinkProps = Omit<ComponentProps<typeof NavLink>, 'to' | 'end'>

/**
 * The logo / site name link to the home page of the current locale.
 * Text children are the accessible name as they are. For a logo without text (SVG/image) the
 * link gets "<site name> – etusivulle" – never override visible text with a different label
 * (WCAG 2.5.3 Label in Name).
 */
export function HomeLink({ children, 'aria-label': ariaLabel, ...rest }: LinkProps & { children: ReactNode }) {
  const home = useHomePath()
  const t = useStrings()
  const textOnly = typeof children === 'string' || typeof children === 'number'
  const label = ariaLabel ?? (textOnly ? undefined : `${site.name} – ${t('homeLinkSuffix')}`)
  return (
    <Link to={home} aria-label={label} data-home-link="" {...rest}>
      {children}
    </Link>
  )
}

/**
 * Main navigation link to a page. aria-current="page" marks the active item (also for subpages,
 * e.g. "Palvelut" stays active on /palvelut/x). The destination opens at the top (ScrollManager).
 */
export function PageLink({ to, ...rest }: NavLinkProps & { to: string }) {
  const home = useHomePath()
  return <NavLink to={to} end={to === home} data-nav-link="" {...rest} />
}

/** Link to a section of a page ("/#palvelut"). Scrolls below the sticky header and focuses it. */
export function SectionLink({ to, ...rest }: LinkProps & { to: string }) {
  return <Link to={to} data-section-link="" {...rest} />
}

/** Renders a main navigation item from useMainNav() with the right primitive. */
export function NavItemLink({
  item,
  className,
  children,
  onClick,
}: {
  item: NavItem
  className?: string | ((state: { isActive: boolean }) => string)
  children?: ReactNode
  onClick?: () => void
}) {
  if (item.kind === 'section') {
    return (
      <SectionLink to={item.to} className={typeof className === 'function' ? className({ isActive: false }) : className} data-nav-link="" onClick={onClick}>
        {children ?? item.label}
      </SectionLink>
    )
  }
  return (
    <PageLink to={item.to} className={className} onClick={onClick}>
      {children ?? item.label}
    </PageLink>
  )
}

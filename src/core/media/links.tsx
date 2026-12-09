import type { ComponentProps, ReactNode } from 'react'
import { track, type AnalyticsEvent } from '../analytics'
import { useStrings } from '../routing/hooks'
import { mailtoHref, telHref } from '../runtime'

type AnchorProps = Omit<ComponentProps<'a'>, 'href' | 'target' | 'rel'>

/** External link that opens in a new tab safely (noopener noreferrer) and says so to screen readers. */
export function ExternalLink({ href, children, ...rest }: AnchorProps & { href: string; children: ReactNode }) {
  const t = useStrings()
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
      <span className="sr-only"> {t('newTab')}</span>
    </a>
  )
}

/** Click-to-call link from a display number ("040 123 4567"). Tracks phone_click (no number sent). */
export function PhoneLink({ phone, children, location, ...rest }: AnchorProps & { phone: string; children?: ReactNode; location?: string }) {
  return (
    <a href={telHref(phone)} onClick={() => track('phone_click', location ? { location } : {})} {...rest}>
      {children ?? phone}
    </a>
  )
}

/** mailto: link. Tracks email_click (no address sent). */
export function EmailLink({ email, children, location, ...rest }: AnchorProps & { email: string; children?: ReactNode; location?: string }) {
  return (
    <a href={mailtoHref(email)} onClick={() => track('email_click', location ? { location } : {})} {...rest}>
      {children ?? email}
    </a>
  )
}

/** Tracked call-to-action click helper for any element: onClick={ctaClick('hero', 'pyyda_tarjous')} */
export const ctaClick = (location: string, label: string, event: AnalyticsEvent = 'cta_click') => () => track(event, { location, label })

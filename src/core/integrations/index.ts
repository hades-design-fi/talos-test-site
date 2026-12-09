/**
 * Zeus add-on readiness: booking and online payments.
 *
 * The starter deliberately contains NO booking engine, database, authentication, administration
 * dashboard or payment code. Bookings (and payments connected to them) run on the separate,
 * reusable Hades Design booking platform; this module only decides what the website may show.
 *
 * The platform is installed on the computer where Hades Design maintains it (currently the
 * owner's desktop computer). Never assume or hardcode its directory. If it is not available when
 * a booking integration is requested, report the missing dependency (Zeus.md §4) – never build a
 * replacement here.
 *
 *   off  – add-on not selected for this customer (default): render nothing booking/payment related
 *   demo – selected, demo build: present a clearly labelled demonstration only; no real bookings,
 *          no notifications, no charges, no real customer data (Zeus §9)
 *   live – selected, production build and the platform URL configured: link to / embed the
 *          customer's booking platform tenant as documented by the platform itself
 *
 * Payment sessions are always created server-side by the booking platform / payment provider.
 * This frontend never holds payment or platform credentials and never trusts browser prices.
 */
import type { SiteConfig, SiteMode } from '../../../site.config'
import { site } from '../runtime'

export type IntegrationStatus = 'off' | 'demo' | 'live'

export function bookingStatusFor(config: SiteConfig, mode: SiteMode): IntegrationStatus {
  const booking = config.integrations.booking
  if (!booking.selected) return 'off'
  if (mode !== 'production') return 'demo'
  return booking.platformUrl ? 'live' : 'off'
}

export function paymentsStatusFor(config: SiteConfig, mode: SiteMode): IntegrationStatus {
  const payments = config.integrations.payments
  if (!payments.selected) return 'off'
  if (mode !== 'production') return 'demo'
  // Live payments additionally require the booking platform (or another approved backend).
  return payments.provider && bookingStatusFor(config, mode) === 'live' ? 'live' : 'off'
}

export const bookingStatus = bookingStatusFor(site, __SITE_MODE__)
export const paymentsStatus = paymentsStatusFor(site, __SITE_MODE__)

/** URL of the customer's booking platform tenant – only when live. */
export function bookingUrl(): string | null {
  return bookingStatus === 'live' ? site.integrations.booking.platformUrl : null
}

/**
 * Pure URL helpers (no build constants, no browser APIs) – safe to import from the route
 * registry, structured-data builders, Node scripts and tests. runtime.ts re-exports them with
 * the build's defaults.
 */

/** Absolute URL of a route path or public file: absoluteUrl('/palvelut', 'https://x.fi/repo/') → https://x.fi/repo/palvelut */
export function absoluteUrl(path: string, siteUrl: string): string {
  const clean = path.replace(/^\/+/, '')
  return clean ? `${siteUrl}${clean}` : siteUrl
}

/**
 * tel: href from a Finnish display number: "040 123 4567" → "tel:+358401234567".
 * Numbers that already start with "+" keep their country code.
 */
export function telHref(display: string): string {
  // "+358 (0)40 …": the bracketed trunk zero is dropped in international format.
  const digits = display.replace(/\(0\)/g, '').replace(/[^\d+]/g, '')
  if (!digits) return ''
  const e164 = digits.startsWith('+') ? digits : digits.startsWith('00') ? `+${digits.slice(2)}` : `+358${digits.replace(/^0/, '')}`
  return `tel:${e164}`
}

export function mailtoHref(email: string): string {
  return email ? `mailto:${email.trim()}` : ''
}

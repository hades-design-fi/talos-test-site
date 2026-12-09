/**
 * Structured data (schema.org JSON-LD) builders. They only output fields that have a value, so
 * nothing is invented: fill site.config.ts → business with VERIFIED facts (docs/CONTENT_SOURCES.md).
 * Never add ratings, reviews or claims that are not verified.
 */
import type { SiteConfig } from '../../../site.config'
import { telHref } from '../urls'

type Json = Record<string, unknown>

const compact = (obj: Json): Json =>
  Object.fromEntries(
    Object.entries(obj).filter(([, v]) => v !== undefined && v !== '' && v !== null && !(Array.isArray(v) && v.length === 0)),
  )

export const businessId = (siteUrl: string) => `${siteUrl}#organization`

/** Organization / LocalBusiness from site.business. Null until the official legal name is set. */
export function businessJsonLd(site: SiteConfig, siteUrl: string, imageUrl?: string): Json | null {
  const b = site.business
  if (!b.legalName.trim()) return null
  const address =
    b.address.street && b.address.city
      ? compact({
          '@type': 'PostalAddress',
          streetAddress: b.address.street,
          postalCode: b.address.postalCode,
          addressLocality: b.address.city,
          addressCountry: b.address.country,
        })
      : undefined
  return compact({
    '@context': 'https://schema.org',
    '@type': b.schemaType || 'LocalBusiness',
    '@id': businessId(siteUrl),
    name: b.legalName,
    alternateName: site.name !== b.legalName ? site.name : undefined,
    url: siteUrl,
    image: imageUrl,
    telephone: b.phone ? telHref(b.phone).replace('tel:', '') : undefined,
    email: b.email,
    address,
    identifier: b.businessId ? { '@type': 'PropertyValue', propertyID: 'Y-tunnus', value: b.businessId } : undefined,
    areaServed: b.areaServed.map((name) => ({ '@type': 'Place', name })),
    sameAs: [...b.sameAs],
  })
}

export function breadcrumbJsonLd(items: ReadonlyArray<{ name: string; url: string }>): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
  }
}

export function faqJsonLd(items: ReadonlyArray<{ question: string; answer: string }>): Json {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.question, acceptedAnswer: { '@type': 'Answer', text: f.answer } })),
  }
}

export function serviceJsonLd(input: { name: string; description: string; url: string; siteUrl: string; areaServed?: readonly string[] }): Json {
  return compact({
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: input.name,
    description: input.description,
    url: input.url,
    provider: { '@id': businessId(input.siteUrl) },
    areaServed: (input.areaServed ?? []).map((name) => ({ '@type': 'Place', name })),
  })
}

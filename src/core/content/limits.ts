/**
 * Block limits and validation (docs/TALOS.md). Every layout is designed for the whole range these
 * limits allow; TALOS's gates enforce the same limits before it writes a record. Pure functions,
 * used by the content tests (npm test) – an invalid record fails CI and therefore deploy.
 */
import type { BlockName, ContentImage, TalosContract } from './types'

export const limits = {
  headingMax: 80,
  paragraphMax: 600,
  paragraphsMax: 6,
  infoTextMax: 300,
  titleMax: 120,
  shortTextMax: 300,
  imageMinWidth: 800,
  cardGrid: [1, 12],
  /** Not a design limit: a safeguard against abnormal storage growth (about 400 MB of images). */
  gallery: [1, 1000],
  /** Gallery images shown before "show more"; the rest load lazily when opened. */
  galleryShown: 12,
  schedule: [1, 60],
  priceList: [1, 30],
  eventList: [1, 50],
} as const

const isoDate = /^\d{4}-\d{2}-\d{2}$/

/** Shown on `today` (ISO date) given optional validFrom / validUntil. */
export function isActive(item: { validFrom?: string; validUntil?: string }, today: string): boolean {
  return (item.validFrom === undefined || item.validFrom <= today) && (item.validUntil === undefined || item.validUntil >= today)
}

type Check = (value: unknown, path: string) => string[]

const text = (max: number, required = true): Check => (value, path) => {
  if (value === undefined && !required) return []
  if (typeof value !== 'string' || value.trim() === '') return [`${path}: text required`]
  return value.length > max ? [`${path}: longer than ${max} characters`] : []
}
const optionalText = (max: number): Check => text(max, false)
const date: Check = (value, path) => (typeof value === 'string' && isoDate.test(value) ? [] : [`${path}: ISO date YYYY-MM-DD required`])
const optionalDate: Check = (value, path) => (value === undefined ? [] : date(value, path))
const image: Check = (value, path) => {
  const img = value as Partial<ContentImage> | undefined
  if (!img || typeof img !== 'object') return [`${path}: image required`]
  const problems = [...text(300)(img.src, `${path}.src`), ...optionalText(300)(img.thumb, `${path}.thumb`), ...text(250)(img.alt, `${path}.alt`)]
  if (typeof img.width !== 'number' || img.width < limits.imageMinWidth) problems.push(`${path}: at least ${limits.imageMinWidth} px wide`)
  if (typeof img.height !== 'number' || img.height <= 0) problems.push(`${path}: height required`)
  return problems
}
const optionalImage: Check = (value, path) => (value === undefined ? [] : image(value, path))
const dated: Check = (value, path) => {
  const item = value as { validFrom?: unknown; validUntil?: unknown }
  return [...optionalDate(item.validFrom, `${path}.validFrom`), ...optionalDate(item.validUntil, `${path}.validUntil`)]
}
const status: Check = (value, path) => (value === undefined || value === 'scheduled' || value === 'cancelled' ? [] : [`${path}: unknown status`])

function list(range: readonly [number, number], item: (value: Record<string, unknown>, path: string) => string[]): Check {
  return (value, path) => {
    if (!Array.isArray(value)) return [`${path}: list required`]
    const problems: string[] = []
    if (value.length < range[0] || value.length > range[1]) problems.push(`${path}: ${range[0]}–${range[1]} items allowed, found ${value.length}`)
    value.forEach((entry, index) => problems.push(...dated(entry, `${path}[${index}]`), ...item(entry as Record<string, unknown>, `${path}[${index}]`)))
    return problems
  }
}

const textBlock = (value: unknown, path: string): string[] => {
  const data = value as { heading?: unknown; paragraphs?: unknown }
  if (!data || typeof data !== 'object') return [`${path}: object required`]
  const problems = optionalText(limits.headingMax)(data.heading, `${path}.heading`)
  if (!Array.isArray(data.paragraphs) || data.paragraphs.length > limits.paragraphsMax) problems.push(`${path}.paragraphs: up to ${limits.paragraphsMax} paragraphs`)
  else data.paragraphs.forEach((p, i) => problems.push(...text(limits.paragraphMax)(p, `${path}.paragraphs[${i}]`)))
  return problems
}

export const validators: { [B in BlockName]: Check } = {
  text: textBlock,
  imageText: (value, path) => [...textBlock(value, path), ...image((value as { image?: unknown })?.image, `${path}.image`)],
  cardGrid: list(limits.cardGrid, (c, p) => [
    ...text(limits.titleMax)(c.title, `${p}.title`),
    ...optionalText(limits.paragraphMax)(c.text, `${p}.text`),
    ...optionalImage(c.image, `${p}.image`),
    ...optionalDate(c.date, `${p}.date`),
  ]),
  gallery: (value, path) => [
    ...list(limits.gallery, (img, p) => image(img, p))(value, path),
    ...(Array.isArray(value) ? value.flatMap((img, i) => (value.findIndex((other) => (other as ContentImage)?.src === (img as ContentImage)?.src) < i ? [`${path}[${i}]: the same image twice`] : [])) : []),
  ],
  schedule: list(limits.schedule, (r, p) => [
    ...date(r.date, `${p}.date`),
    ...text(limits.titleMax)(r.title, `${p}.title`),
    ...optionalText(20)(r.time, `${p}.time`),
    ...optionalText(limits.titleMax)(r.place, `${p}.place`),
    ...status(r.status, `${p}.status`),
  ]),
  priceList: list(limits.priceList, (r, p) => [
    ...text(limits.titleMax)(r.item, `${p}.item`),
    ...(typeof r.price === 'string' && /\d/.test(r.price) && /€|EUR/.test(r.price) ? [] : [`${p}.price: amount with currency required`]),
    ...optionalText(60)(r.category, `${p}.category`),
    ...optionalText(30)(r.unit, `${p}.unit`),
    ...optionalText(limits.shortTextMax)(r.note, `${p}.note`),
  ]),
  eventList: list(limits.eventList, (e, p) => [
    ...text(limits.titleMax)(e.title, `${p}.title`),
    ...date(e.date, `${p}.date`),
    ...optionalText(20)(e.time, `${p}.time`),
    ...optionalText(limits.titleMax)(e.place, `${p}.place`),
    ...optionalText(limits.paragraphMax)(e.description, `${p}.description`),
    ...status(e.status, `${p}.status`),
  ]),
  infoBox: (value, path) => {
    const box = value as Record<string, unknown>
    if (!box || typeof box !== 'object') return [`${path}: object required`]
    return [
      ...dated(box, path),
      ...text(limits.headingMax)(box.heading, `${path}.heading`),
      ...text(limits.infoTextMax)(box.text, `${path}.text`),
      ...(box.tone === 'info' || box.tone === 'warning' ? [] : [`${path}.tone: info or warning`]),
    ]
  },
  cta: (value, path) => {
    const cta = value as Record<string, unknown>
    if (!cta || typeof cta !== 'object') return [`${path}: object required`]
    return [...text(40)(cta.label, `${path}.label`), ...text(300)(cta.href, `${path}.href`)]
  },
}

/** Reads a field path; "notices[]" reads the array "notices". */
export function readField(record: Record<string, unknown>, from: string): unknown {
  return record[from.replace(/\[\]$/, '')]
}

/** Validates one record against its section's template. A missing field only drops its block. */
export function validateRecord(record: unknown, template: TalosContract['sections'][number]['template'], contract: Pick<TalosContract, 'allowedLinks'> = {}): string[] {
  if (!record || typeof record !== 'object') return ['record: object required']
  const problems: string[] = []
  for (const entry of template) {
    const value = readField(record as Record<string, unknown>, entry.from)
    // No data drops the block (resolveTemplate), so an empty list is valid too.
    if (value === undefined || value === null || (Array.isArray(value) && value.length === 0)) continue
    const values = entry.from.endsWith('[]') ? (Array.isArray(value) ? value : [value]) : [value]
    values.forEach((v, i) => problems.push(...validators[entry.block](v, entry.from.endsWith('[]') ? `${entry.from.slice(0, -2)}[${i}]` : entry.from)))
    if (entry.block === 'cta') {
      const href = (value as { href?: unknown }).href
      if (typeof href === 'string' && !isAllowedLink(href, contract.allowedLinks ?? [])) problems.push(`${entry.from}.href: link not allowed`)
    }
  }
  return problems
}

/** Site-internal paths always; external links only with an allowlisted prefix. */
export function isAllowedLink(href: string, allowed: readonly string[]): boolean {
  if (href.startsWith('/') && !href.startsWith('//')) return true
  return allowed.some((prefix) => href.startsWith(prefix))
}

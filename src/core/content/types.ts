/**
 * TALOS-ready content layer (docs/TALOS.md): records hold the facts, templates map record fields to
 * reusable blocks, and blocks render them. Facts change through records only; marketing copy stays
 * in TSX. Types only – nothing here reaches the browser bundle by itself.
 */

export interface ContentImage {
  src: string
  /** A smaller rendition of the same image for grids (TALOS writes a 640 px WebP). */
  thumb?: string
  alt: string
  /** The full image's size; the thumbnail keeps its aspect ratio. */
  width: number
  height: number
}

/** Optional on any list item: shown only between these dates (inclusive), ISO YYYY-MM-DD. */
export interface Dated {
  validFrom?: string
  validUntil?: string
}

export interface TextData {
  heading?: string
  paragraphs: string[]
}
export interface ImageTextData extends TextData {
  image: ContentImage
}
export interface Card extends Dated {
  title: string
  text?: string
  image?: ContentImage
  date?: string
}
export interface ScheduleRow extends Dated {
  date: string
  time?: string
  title: string
  place?: string
  status?: 'scheduled' | 'cancelled'
}
export interface PriceRow extends Dated {
  item: string
  /** Display price including the currency, e.g. "3,10 €". */
  price: string
  category?: string
  unit?: string
  note?: string
}
export interface EventItem extends Dated {
  title: string
  date: string
  time?: string
  place?: string
  description?: string
  status?: 'scheduled' | 'cancelled'
}
export interface InfoBoxData extends Dated {
  heading: string
  text: string
  tone: 'info' | 'warning'
}
export interface CtaData {
  label: string
  href: string
}

/** The data each block takes. List blocks take their array directly from the record field. */
export interface BlockData {
  text: TextData
  imageText: ImageTextData
  cardGrid: Card[]
  /** Newest first: TALOS adds new images at the top. */
  gallery: ContentImage[]
  schedule: ScheduleRow[]
  priceList: PriceRow[]
  eventList: EventItem[]
  infoBox: InfoBoxData
  cta: CtaData
}
export type BlockName = keyof BlockData

export type Lifecycle = 'period' | 'list' | 'singleton' | 'temporary'

export interface TemplateEntry {
  block: BlockName
  /** Record field. "field[]" renders one block per array item. */
  from: string
}

/** One managed section in src/content/talos.json. */
export interface SectionContract {
  id: string
  lifecycle: Lifecycle
  /** Record file, relative to the project root, e.g. "src/content/theatre.json". */
  record: string
  pages: string[]
  description: string
  template: TemplateEntry[]
}

export interface TalosContract {
  sections: SectionContract[]
  /** External link prefixes a call to action may use, besides site-internal paths. */
  allowedLinks?: string[]
}

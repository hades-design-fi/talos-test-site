/**
 * Default content blocks (docs/TALOS.md). Project-owned starting points: semantic, accessible and
 * deliberately unstyled. Style them with the project's tokens and classes, or replace any block with
 * a bespoke component that accepts the same data (pass it to ContentZone's `blocks`).
 */
import type { ReactNode } from 'react'
import type { BlockData, BlockName, Card, ContentImage, EventItem, PriceRow, ScheduleRow } from '../core/content/types'

export interface BlockProps<B extends BlockName> {
  data: BlockData[B]
  /** Heading level for the block's own heading, so the page outline stays correct. */
  level: 2 | 3 | 4
  /** Visible label for cancelled items, in the site's language. */
  cancelledLabel: string
  /** The site's base path (BASE_PATH), prefixed to site-internal links. */
  basePath: string
}

/** Site-internal paths ("/liput", "/#yhteys") get the base path; external links stay as they are. */
export function resolveHref(href: string, basePath: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href
  return `${basePath.replace(/\/$/, '')}${href}`
}

export type BlockComponents = { [B in BlockName]: (props: BlockProps<B>) => ReactNode }

function Heading({ level, children }: { level: 2 | 3 | 4; children: ReactNode }) {
  const Tag = `h${level}` as const
  return <Tag>{children}</Tag>
}

function Img({ image }: { image: ContentImage }) {
  return <img src={image.src} alt={image.alt} width={image.width} height={image.height} loading="lazy" decoding="async" />
}

function Cancelled({ status, label }: { status: 'scheduled' | 'cancelled' | undefined; label: string }) {
  return status === 'cancelled' ? <strong data-status="cancelled"> {label}</strong> : null
}

export const defaultBlocks: BlockComponents = {
  text: ({ data, level }) => (
    <section data-block="text">
      {data.heading ? <Heading level={level}>{data.heading}</Heading> : null}
      {data.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
    </section>
  ),
  imageText: ({ data, level }) => (
    <section data-block="imageText">
      <Img image={data.image} />
      <div>
        {data.heading ? <Heading level={level}>{data.heading}</Heading> : null}
        {data.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </section>
  ),
  cardGrid: ({ data, level }) => (
    <ul data-block="cardGrid">
      {data.map((card: Card, i) => (
        <li key={i}>
          {card.image ? <Img image={card.image} /> : null}
          <Heading level={level}>{card.title}</Heading>
          {card.date ? <p><time dateTime={card.date}>{card.date}</time></p> : null}
          {card.text ? <p>{card.text}</p> : null}
        </li>
      ))}
    </ul>
  ),
  gallery: ({ data }) => (
    <ul data-block="gallery">
      {data.map((image, i) => <li key={i}><Img image={image} /></li>)}
    </ul>
  ),
  schedule: ({ data, cancelledLabel }) => (
    // A list, not a table: it wraps on narrow screens without project CSS (extreme-content test).
    <ul data-block="schedule">
      {data.map((row: ScheduleRow, i) => (
        <li key={i} data-status={row.status ?? 'scheduled'}>
          <time dateTime={row.date}>{row.date}</time>{row.time ? ` ${row.time}` : ''}
          {' – '}{row.title}<Cancelled status={row.status} label={cancelledLabel} />
          {row.place ? `, ${row.place}` : ''}
        </li>
      ))}
    </ul>
  ),
  priceList: ({ data }) => (
    <dl data-block="priceList">
      {data.map((row: PriceRow, i) => (
        <div key={i}>
          <dt>{row.category ? `${row.category}: ` : ''}{row.item}</dt>
          <dd>{row.price}{row.unit ? ` / ${row.unit}` : ''}{row.note ? ` (${row.note})` : ''}</dd>
        </div>
      ))}
    </dl>
  ),
  eventList: ({ data, level, cancelledLabel }) => (
    <ul data-block="eventList">
      {data.map((event: EventItem, i) => (
        <li key={i} data-status={event.status ?? 'scheduled'}>
          <Heading level={level}>{event.title}<Cancelled status={event.status} label={cancelledLabel} /></Heading>
          <p><time dateTime={event.date}>{event.date}</time>{event.time ? ` ${event.time}` : ''}{event.place ? `, ${event.place}` : ''}</p>
          {event.description ? <p>{event.description}</p> : null}
        </li>
      ))}
    </ul>
  ),
  infoBox: ({ data, level }) => (
    <aside data-block="infoBox" data-tone={data.tone} role={data.tone === 'warning' ? 'alert' : 'note'}>
      <Heading level={level}>{data.heading}</Heading>
      <p>{data.text}</p>
    </aside>
  ),
  cta: ({ data, basePath }) => (
    <p data-block="cta"><a href={resolveHref(data.href, basePath)}>{data.label}</a></p>
  ),
}

import cafePrices from '../content/cafe-prices.json'
import events from '../content/events.json'
import gallery from '../content/gallery.json'
import notices from '../content/notices.json'
import openingHours from '../content/opening-hours.json'
import services from '../content/services.json'
import contract from '../content/talos.json'
import theatre from '../content/theatre.json'
import { ContentZone } from '../core/content/ContentZone'
import { BASE_PATH } from '../core/runtime'
import type { TalosContract } from '../core/content/types'

/**
 * The TALOS test website's managed sections (TALOS repository, docs/TESTING.md "The test environment").
 * Every record is written by TALOS; this file only decides where each section appears.
 */
const records: Record<string, Record<string, unknown>> = {
  theatre,
  events,
  services,
  'cafe-prices': cafePrices,
  notices,
  gallery,
}
const titles: Record<string, string> = {
  theatre: 'Kesäteatteri',
  events: 'Tapahtumat',
  services: 'Palvelut',
  'cafe-prices': 'Kahvilan hinnasto',
  notices: 'Tiedotteet',
  gallery: 'Kuvagalleria',
}

/** Bespoke component for a singleton record (shows that TALOS records can drive custom designs). */
function OpeningHours() {
  const { weekdays, saturday, sunday } = openingHours.current
  return (
    <dl data-section="opening-hours">
      <dt>ma–pe</dt>
      <dd>{weekdays}</dd>
      <dt>la</dt>
      <dd>{saturday}</dd>
      <dt>su</dt>
      <dd>{sunday}</dd>
    </dl>
  )
}

export function TalosSections() {
  return (
    <>
      {(contract as TalosContract).sections.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="border-t border-neutral-300 py-12">
          <h2 id={`${section.id}-title`} className="text-2xl font-bold">
            {section.id === 'opening-hours' ? 'Kahvilan aukioloajat' : titles[section.id]}
          </h2>
          {section.id === 'opening-hours' ? <OpeningHours /> : <ContentZone record={records[section.id] ?? {}} template={section.template} level={3} basePath={BASE_PATH} />}
        </section>
      ))}
    </>
  )
}

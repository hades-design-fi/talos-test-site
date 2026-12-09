/**
 * STARTER TEST INTERFACE – Hermes single-page architecture: section navigation (Etusivu,
 * Palvelut, Yritys, Yhteystiedot), sticky-header offsets and the simple contact form.
 * Neutral placeholder text only – real content comes from the customer research.
 */
import { contactForm } from '../../core/forms/presets'
import { SectionLink } from '../../core/routing/links'
import { ExampleForm } from '../ExampleForm'
import { TalosSections } from '../../talos/TalosSections'

const filler =
  'Tämä kappale on teknisen pohjan täytetekstiä. Se pitää osion riittävän korkeana, jotta ankkurilinkit, sticky-otsakkeen huomioiva vieritys ja selaimen takaisin-painike voidaan testata.'

export function HermesHome() {
  return (
    <>
      <section aria-labelledby="hero-title" className="py-16">
        <h1 id="hero-title" className="text-4xl font-bold">
          Yksisivuisen sivuston testinäkymä
        </h1>
        <p className="mt-4 max-w-2xl text-lg">
          Hermes-paketin tekninen testinäkymä: yksi sivu, osioihin vievä navigaatio ja yksinkertainen yhteydenottolomake.
        </p>
        <p className="mt-6">
          <SectionLink to="/#yhteys" className="inline-block rounded bg-neutral-900 px-5 py-3 font-semibold text-white">
            Ota yhteyttä
          </SectionLink>
        </p>
      </section>
      <TalosSections />

      <section id="palvelut" aria-labelledby="palvelut-title" className="min-h-[80vh] border-t border-neutral-300 py-12">
        <h2 id="palvelut-title" className="text-2xl font-bold">
          Palvelut
        </h2>
        <p className="mt-4 max-w-2xl">{filler}</p>
      </section>
      <section id="yritys" aria-labelledby="yritys-title" className="min-h-[80vh] border-t border-neutral-300 py-12">
        <h2 id="yritys-title" className="text-2xl font-bold">
          Yritys
        </h2>
        <p className="mt-4 max-w-2xl">{filler}</p>
      </section>
      <section id="yhteys" aria-labelledby="yhteys-title" className="border-t border-neutral-300 py-12">
        <h2 id="yhteys-title" className="text-2xl font-bold">
          Yhteystiedot
        </h2>
        <p className="mt-4 mb-8 max-w-2xl">Yksinkertainen yhteydenottolomake: nimi, sähköposti, puhelinnumero (vapaaehtoinen) ja viesti.</p>
        <ExampleForm spec={contactForm('fi')} submitLabel="Lähetä viesti" />
      </section>
    </>
  )
}

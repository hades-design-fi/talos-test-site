/**
 * STARTER TEST INTERFACE – Apollo/Zeus multi-page architecture (Finnish + optional English).
 * Neutral placeholder text only.
 */
import { Link } from 'react-router'
import { useLocale } from '../../core/routing/hooks'

const copy = {
  fi: {
    homeTitle: 'Teknisen pohjan testisivu',
    homeLead: 'Apollo- ja Zeus-pakettien monisivuinen testinäkymä. Sisältö, rakenne ja visuaalinen ilme suunnitellaan aina asiakaskohtaisesti.',
    toServices: 'Siirry palveluihin',
    toContact: 'Ota yhteyttä',
    servicesTitle: 'Esimerkkipalvelut',
    servicesLead: 'Palvelusivu, jolla on sivun sisäinen ankkurilinkki ja sisäkkäinen alasivu.',
    toSection: 'Siirry esimerkkiosioon',
    toDetail: 'Avaa esimerkkipalvelu',
    section: 'Esimerkkiosio',
    sectionId: 'esimerkkiosio',
    detailTitle: 'Esimerkkipalvelu',
    detailLead: 'Sisäkkäinen alasivu: suora linkki ja sivun päivitys toimivat, ja ”Palvelut” näkyy aktiivisena valikossa.',
    back: 'Takaisin palveluihin',
    filler:
      'Tämä kappale on teknisen pohjan täytetekstiä. Se pitää sivun riittävän pitkänä, jotta vieritys, navigointi ja selaimen takaisin-painike voidaan testata.',
    services: '/palvelut',
    detail: '/palvelut/esimerkkipalvelu',
    contact: '/yhteystiedot',
  },
  en: {
    homeTitle: 'Technical starter test page',
    homeLead: 'Multi-page test view of the Apollo and Zeus packages. Content, structure and design are always created for each customer.',
    toServices: 'Go to services',
    toContact: 'Contact us',
    servicesTitle: 'Example services',
    servicesLead: 'A service page with an in-page anchor link and a nested subpage.',
    toSection: 'Go to the example section',
    toDetail: 'Open the example service',
    section: 'Example section',
    sectionId: 'example-section',
    detailTitle: 'Example service',
    detailLead: 'A nested subpage: direct links and refreshes work, and "Services" is marked active in the navigation.',
    back: 'Back to services',
    filler:
      'This paragraph is placeholder text of the technical starter. It keeps the page long enough to test scrolling, navigation and the browser back button.',
    services: '/en/services',
    detail: '/en/services/example-service',
    contact: '/en/contact',
  },
}

const useCopy = () => copy[useLocale()]
const button = 'inline-block rounded bg-neutral-900 px-5 py-3 font-semibold text-white'
const secondary = 'inline-block rounded border border-neutral-900 px-5 py-3 font-semibold'

function Filler({ text, tall = true }: { text: string; tall?: boolean }) {
  return (
    <div className={tall ? 'min-h-[110vh] py-8' : 'py-8'}>
      <p className="max-w-2xl">{text}</p>
    </div>
  )
}

export function MultipageHome() {
  const c = useCopy()
  return (
    <>
      <section aria-labelledby="hero-title" className="py-16">
        <h1 id="hero-title" className="text-4xl font-bold">
          {c.homeTitle}
        </h1>
        <p className="mt-4 max-w-2xl text-lg">{c.homeLead}</p>
        <p className="mt-6 flex flex-wrap gap-3">
          <Link to={c.contact} className={button}>
            {c.toContact}
          </Link>
          <Link to={c.services} className={secondary}>
            {c.toServices}
          </Link>
        </p>
      </section>
      <Filler text={c.filler} />
      <Filler text={c.filler} />
    </>
  )
}

export function MultipageServices() {
  const c = useCopy()
  return (
    <>
      <section className="py-16">
        <h1 className="text-4xl font-bold">{c.servicesTitle}</h1>
        <p className="mt-4 max-w-2xl text-lg">{c.servicesLead}</p>
        <ul className="mt-6 list-disc space-y-2 pl-6">
          <li>
            <Link to={`${c.services}#${c.sectionId}`} className="underline">
              {c.toSection}
            </Link>
          </li>
          <li>
            <Link to={c.detail} className="underline">
              {c.toDetail}
            </Link>
          </li>
        </ul>
      </section>
      <Filler text={c.filler} />
      <section id={c.sectionId} aria-labelledby="section-title" className="min-h-[60vh] border-t border-neutral-300 py-12">
        <h2 id="section-title" className="text-2xl font-bold">
          {c.section}
        </h2>
        <p className="mt-4 max-w-2xl">{c.filler}</p>
      </section>
    </>
  )
}

export function MultipageServiceDetail() {
  const c = useCopy()
  return (
    <>
      <section className="py-16">
        <h1 className="text-4xl font-bold">{c.detailTitle}</h1>
        <p className="mt-4 max-w-2xl text-lg">{c.detailLead}</p>
        <p className="mt-6">
          <Link to={c.services} className={secondary}>
            {c.back}
          </Link>
        </p>
      </section>
      <Filler text={c.filler} />
    </>
  )
}

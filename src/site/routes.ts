/**
 * STARTER TEST INTERFACE – example routes. Delete src/examples when the real design starts.
 *
 * hermes:        one page ("/") with section navigation + privacy notice + 404
 * apollo / zeus: home, services, nested service page, contact (advanced form), privacy notice + 404,
 *                plus English versions when site.locales includes "en" (Zeus multilingual)
 */
import { site } from '../../site.config'
import type { RouteDef } from '../core/routing/routes'

const notFound: RouteDef = {
  id: 'notFound',
  path: '/404',
  kind: 'notFound',
  title: 'Sivua ei löytynyt',
  description: 'Hakemaasi sivua ei löytynyt. Palaa etusivulle tai valitse sivu valikosta.',
}

/** Every site has a privacy notice (id or translationKey "privacy"), linked from every footer. */
const privacyFi: RouteDef = {
  id: 'privacy',
  path: '/tietosuojaseloste',
  translationKey: 'privacy',
  title: 'Tietosuojaseloste',
  description: 'Miten sivusto käsittelee henkilötietoja: rekisterinpitäjä, käsiteltävät tiedot, palveluntarjoajat, säilytysaika ja oikeutesi.',
}

const privacyEn: RouteDef = {
  id: 'privacy-en',
  path: '/en/privacy',
  locale: 'en',
  translationKey: 'privacy',
  title: 'Privacy notice',
  description: 'How this website processes personal data: the controller, the data processed, service providers, retention and your rights.',
}

const hermes: RouteDef[] = [
  {
    id: 'home',
    path: '/',
    title: 'Yksisivuisen sivuston testinäkymä',
    description:
      'Hades Design -teknisen pohjan yksisivuinen testinäkymä: osioihin vievä navigaatio, yksinkertainen yhteydenottolomake ja tekniset tarkistukset.',
    nav: { label: 'Etusivu', order: 0 },
    sections: [
      { id: 'palvelut', label: 'Palvelut', nav: true },
      { id: 'yritys', label: 'Yritys', nav: true },
      { id: 'yhteys', label: 'Yhteystiedot', nav: true },
    ],
  },
  privacyFi,
  notFound,
]

const multipageFi: RouteDef[] = [
  {
    id: 'home',
    path: '/',
    translationKey: 'home',
    title: 'Teknisen pohjan testisivu',
    description:
      'Hades Design -teknisen pohjan monisivuinen testinäkymä: reititys, sivukohtainen hakukoneoptimointi, lomakkeet ja tekniset tarkistukset.',
    nav: { label: 'Etusivu', order: 0 },
  },
  {
    id: 'services',
    path: '/palvelut',
    translationKey: 'services',
    title: 'Esimerkkipalvelut',
    description:
      'Esimerkki palvelusivusta: sivun sisäiset ankkurilinkit, alasivut ja murupolun rakenteinen data teknisen pohjan testejä varten.',
    nav: { label: 'Palvelut', order: 10 },
    sections: [{ id: 'esimerkkiosio', label: 'Esimerkkiosio' }],
  },
  {
    id: 'service-detail',
    path: '/palvelut/esimerkkipalvelu',
    translationKey: 'service-detail',
    title: 'Esimerkkipalvelu',
    description:
      'Esimerkki sisäkkäisestä alasivusta: suora linkki, sivun päivitys ja aktiivinen valikkokohta toimivat myös GitHub Pagesissa.',
  },
  {
    id: 'contact',
    path: '/yhteystiedot',
    translationKey: 'contact',
    title: 'Yhteydenotto – laaja lomake-esimerkki',
    description:
      'Esimerkki laajasta yhteydenottolomakkeesta: palvelun valinta, ehdolliset kentät, saavutettava virheiden käsittely ja demolähetys.',
    nav: { label: 'Yhteystiedot', order: 30 },
  },
  privacyFi,
]

const multipageEn: RouteDef[] = [
  {
    id: 'home-en',
    path: '/en',
    locale: 'en',
    translationKey: 'home',
    title: 'Technical starter test page',
    description:
      'Multi-page test view of the Hades Design technical starter in English: routing, page-specific SEO, forms and technical checks.',
    nav: { label: 'Home', order: 0 },
  },
  {
    id: 'services-en',
    path: '/en/services',
    locale: 'en',
    translationKey: 'services',
    title: 'Example services',
    description: 'Example service page in English: in-page anchor links, subpages and breadcrumb structured data for the starter tests.',
    nav: { label: 'Services', order: 10 },
    sections: [{ id: 'example-section', label: 'Example section' }],
  },
  {
    id: 'service-detail-en',
    path: '/en/services/example-service',
    locale: 'en',
    translationKey: 'service-detail',
    title: 'Example service',
    description: 'Example nested subpage in English: direct links, refreshes and the active navigation item also work on GitHub Pages.',
  },
  {
    id: 'contact-en',
    path: '/en/contact',
    locale: 'en',
    translationKey: 'contact',
    title: 'Contact – advanced form example',
    description: 'Example of an advanced contact form in English: service selection, conditional fields, accessible errors and a demo submission.',
    nav: { label: 'Contact', order: 30 },
  },
  privacyEn,
]

export const exampleRoutes: readonly RouteDef[] =
  site.package === 'hermes' ? hermes : [...multipageFi, ...(site.locales.includes('en') ? multipageEn : []), notFound]

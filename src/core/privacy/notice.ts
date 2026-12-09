/**
 * TIETOSUOJASELOSTE (privacy notice) generator – pure data, unit tested.
 *
 * Every Hades Design site publishes a privacy notice, demo and production alike (Prompt.md §11).
 * The text is built from facts, never from assumptions:
 *   - who the controller is: site.config.ts → business (verified facts)
 *   - what this BUILD does: form delivery (demo / disabled / live), analytics, click-to-load embeds
 *   - the customer's own decisions: site.config.ts → privacy (retention, date)
 * so a demo never claims processing it does not do, and a production site never hides the
 * processing it does. The notice is a GDPR Art. 13 information notice, not a legal opinion: the
 * customer approves the text before the production launch.
 *
 * Invisible Cloudflare Turnstile REQUIRES a reference to Cloudflare's Turnstile Privacy Addendum
 * in the privacy policy – included whenever the live form is active.
 */
import type { LocaleCode, SiteConfig } from '../../../site.config'

export type Inline = string | { text: string; href: string }
export type PrivacyBlock = { type: 'p'; content: Inline[] } | { type: 'ul'; items: Inline[][] }
export interface PrivacySection {
  /** Stable id, also the element id: "rekisterinpitaja", "tiedot" … */
  id: string
  heading: string
  blocks: PrivacyBlock[]
}

/** demo = nothing leaves the browser; disabled = production without backend; none = no form. */
export type FormDelivery = 'demo' | 'apps-script' | 'disabled' | 'none'

export interface PrivacyFacts {
  locale: LocaleCode
  site: Pick<SiteConfig, 'name' | 'business' | 'privacy'>
  formDelivery: FormDelivery
  /** Visible labels of the fields the site's forms collect (empty = described generically). */
  formFields: readonly string[]
  /** Analytics configured for this build (it still runs only after consent). */
  analytics: boolean
}

export interface PrivacyNoticeContent {
  title: string
  intro: string
  sections: PrivacySection[]
  /** "Päivitetty 3.12.2026." – empty when site.privacy.updated is not set. */
  updated: string
}

export const TURNSTILE_PRIVACY_ADDENDUM = 'https://www.cloudflare.com/turnstile-privacy-policy/'
export const COMPLAINT_AUTHORITY = { fi: 'https://tietosuoja.fi/', en: 'https://tietosuoja.fi/en/' } as const
const GOOGLE_PRIVACY = 'https://policies.google.com/privacy'
const GITHUB_PRIVACY = 'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement'

const p = (...content: Inline[]): PrivacyBlock => ({ type: 'p', content })
const ul = (...items: Inline[][]): PrivacyBlock => ({ type: 'ul', items })
const link = (text: string, href: string): Inline => ({ text, href })

function list(locale: LocaleCode, items: readonly string[]): string {
  return new Intl.ListFormat(locale, { type: 'conjunction' }).format(items)
}

/** "Sähköposti *" → "sähköposti"; duplicates removed. */
export function fieldNames(labels: readonly string[]): string[] {
  const names = labels
    .map((l) => l.replace(/\s*[*:]+\s*$/, '').trim())
    .filter(Boolean)
    .map((l) => l.charAt(0).toLocaleLowerCase('fi') + l.slice(1))
  return [...new Set(names)]
}

function formatDate(iso: string, locale: LocaleCode): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return ''
  const [, y, mo, d] = m
  if (locale === 'fi') return `${Number(d)}.${Number(mo)}.${y}`
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
}

export function privacyNotice(facts: PrivacyFacts): PrivacyNoticeContent {
  return facts.locale === 'fi' ? finnish(facts) : english(facts)
}

function controllerLines(f: PrivacyFacts, labels: { id: string; email: string; phone: string }): Inline[][] {
  const b = f.site.business
  const a = b.address
  const who = b.legalName || f.site.name
  const lines: Inline[][] = [[b.businessId ? `${who} (${labels.id} ${b.businessId})` : who]]
  const address = [a.street, [a.postalCode, a.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  if (address) lines.push([address])
  if (b.email) lines.push([`${labels.email}: `, link(b.email, `mailto:${b.email}`)])
  if (b.phone) lines.push([`${labels.phone}: ${b.phone}`])
  return lines
}

function finnish(f: PrivacyFacts): PrivacyNoticeContent {
  const live = f.formDelivery === 'apps-script'
  const embeds = f.site.privacy.embeds
  const contact = f.site.business.email || f.site.business.phone
  const fields = fieldNames(f.formFields)
  const fieldText = fields.length ? `: ${list('fi', fields)}` : ', kuten nimesi, yhteystietosi ja viestisi'

  const collected: PrivacyBlock[] = []
  if (f.formDelivery === 'apps-script') {
    collected.push(p(`Kun lähetät yhteydenottolomakkeen, käsittelemme lomakkeeseen kirjoittamiasi tietoja${fieldText}. Viestiin liitetään lisäksi sivu, jolta se lähetettiin, ja lähetysaika.`))
  } else if (f.formDelivery === 'demo') {
    collected.push(p('Sivuston yhteydenottolomake ei lähetä eikä tallenna lomakkeeseen kirjoitettuja tietoja: ne eivät lähde selaimestasi.'))
  } else if (f.formDelivery === 'disabled') {
    collected.push(p('Sivuston yhteydenottolomake ei ole käytössä, eikä sen kautta käsitellä tietoja.'))
  }
  collected.push(p('Kun otat yhteyttä puhelimitse tai sähköpostitse, käsittelemme yhteydenotossa antamiasi tietoja.'))
  collected.push(p('Sivuston julkaisupalvelu (GitHub Pages) tallentaa kävijöiden IP-osoitteita tietoturvasyistä.'))

  const purposes: PrivacyBlock[] = [
    p('Käsittelemme tietoja vastataksemme yhteydenottoihin ja tarjouspyyntöihin sekä hoitaaksemme niistä mahdollisesti syntyvän asiakassuhteen. Oikeusperuste on sopimusta edeltävät toimenpiteet pyynnöstäsi (EU:n yleinen tietosuoja-asetus, 6 artiklan 1 kohdan b alakohta) ja muissa yhteydenotoissa oikeutettu etumme vastata yhteydenottoon (f alakohta).'),
    p(live ? 'Roskapostin torjunta ja sivuston tietoturva perustuvat oikeutettuun etuumme (f alakohta).' : 'Sivuston tietoturva perustuu oikeutettuun etuumme (f alakohta).'),
  ]
  if (f.analytics) purposes.push(p('Kävijätilastointi perustuu suostumukseesi (a alakohta). Voit perua suostumuksesi milloin tahansa.'))

  const recipients: Inline[][] = []
  if (live) {
    recipients.push(['Google (Google Apps Script): välittää lomakkeen viestit sähköpostiimme. ', link('Googlen tietosuojakäytäntö', GOOGLE_PRIVACY)])
    recipients.push([
      'Cloudflare (Turnstile): roskapostisuojaus tarkistaa automaattisesti ja näkymättömästi, että lomakkeen lähettäjä on ihminen. Suojaus latautuu vasta, kun alat täyttää lomaketta, ja tarkistus tehdään lähetyksen yhteydessä. Se käsittelee IP-osoitetta ja selaimen teknisiä tietoja, ei lomakkeeseen kirjoittamiasi tietoja. ',
      link('Cloudflaren Turnstile-tietosuojaliite', TURNSTILE_PRIVACY_ADDENDUM),
    ])
  }
  recipients.push(['GitHub (GitHub Pages): sivuston julkaisu. ', link('GitHubin tietosuojaseloste', GITHUB_PRIVACY)])
  if (f.analytics) recipients.push(['Google (Google Analytics): kävijätilastot, vain suostumuksellasi. ', link('Googlen tietosuojakäytäntö', GOOGLE_PRIVACY)])
  if (embeds.includes('google-maps')) {
    recipients.push(['Google (Google Maps): kartta ladataan vasta, kun avaat sen. Silloin Google käsittelee IP-osoitettasi ja voi asettaa evästeitä. ', link('Googlen tietosuojakäytäntö', GOOGLE_PRIVACY)])
  }
  if (embeds.includes('youtube')) {
    recipients.push(['Google (YouTube): video ladataan vasta, kun avaat sen. Silloin Google käsittelee IP-osoitettasi ja voi asettaa evästeitä. ', link('Googlen tietosuojakäytäntö', GOOGLE_PRIVACY)])
  }

  const cookies: PrivacyBlock[] = [
    p(f.analytics
      ? 'Sivusto käyttää kävijätilastoinnin evästeitä vain, jos annat siihen suostumuksen. Valintasi tallennetaan selaimesi tallennustilaan, ja voit muuttaa sitä milloin tahansa.'
      : 'Sivusto ei itse käytä evästeitä eikä tallenna tietoja selaimeesi.'),
  ]
  if (live) cookies.push(p('Roskapostisuojaus käyttää vain sen toiminnan kannalta välttämättömiä tietoja.'))
  if (embeds.length) cookies.push(p('Upotettu ulkopuolinen sisältö (esimerkiksi kartta) voi asettaa evästeitä vasta, kun avaat sen.'))

  const decisions: PrivacyBlock[] = [p('Emme tee automaattisia päätöksiä tai profilointia, joilla olisi sinuun oikeudellisia tai vastaavia vaikutuksia.')]
  if (live) {
    decisions.push(p('Roskapostisuojaus voi automaattisesti estää lomakkeen lähetyksen, jos se tulkitsee lähettäjän botiksi. Voit silloin ottaa yhteyttä puhelimitse tai sähköpostitse.'))
  }

  const retention = f.site.privacy.retention.fi?.trim()
  return {
    title: 'Tietosuojaseloste',
    intro: `Tässä selosteessa kerrotaan, miten ${f.site.business.legalName || f.site.name} käsittelee henkilötietoja tällä verkkosivustolla (EU:n yleinen tietosuoja-asetus, 13 artikla).`,
    sections: [
      { id: 'rekisterinpitaja', heading: 'Rekisterinpitäjä', blocks: [ul(...controllerLines(f, { id: 'Y-tunnus', email: 'Sähköposti', phone: 'Puhelin' }))] },
      { id: 'tiedot', heading: 'Mitä tietoja käsittelemme', blocks: collected },
      { id: 'tarkoitus', heading: 'Käyttötarkoitus ja oikeusperuste', blocks: purposes },
      { id: 'vastaanottajat', heading: 'Palveluntarjoajat ja tietojen vastaanottajat', blocks: [ul(...recipients), p('Emme luovuta tietoja muille kuin edellä mainituille palveluntarjoajille, ellei laki sitä edellytä.')] },
      {
        id: 'siirrot',
        heading: 'Siirrot EU:n ja ETA:n ulkopuolelle',
        blocks: [p('Edellä mainitut palveluntarjoajat ovat yhdysvaltalaisia, joten tietoja voidaan käsitellä myös EU:n ja ETA:n ulkopuolella. Siirrot perustuvat EU:n ja Yhdysvaltojen väliseen tietosuojakehykseen (Data Privacy Framework) tai Euroopan komission vakiosopimuslausekkeisiin.')],
      },
      {
        id: 'sailytys',
        heading: 'Säilytysaika',
        blocks: [
          p(retention || 'Säilytämme yhteydenottoja vain niin kauan kuin niitä tarvitaan yhteydenoton käsittelyyn ja mahdolliseen asiakassuhteeseen.'),
          p('Palveluntarjoajat säilyttävät tekniset lokitiedot omien käytäntöjensä mukaisesti.'),
        ],
      },
      { id: 'evasteet', heading: 'Evästeet', blocks: cookies },
      { id: 'automaattinen-paatoksenteko', heading: 'Automaattinen päätöksenteko', blocks: decisions },
      {
        id: 'oikeudet',
        heading: 'Oikeutesi',
        blocks: [
          p('Sinulla on oikeus saada tietää, mitä tietoja sinusta käsitellään, ja saada niistä jäljennös, oikaista virheelliset tiedot, pyytää tietojen poistamista tai käsittelyn rajoittamista, vastustaa oikeutettuun etuun perustuvaa käsittelyä ja siirtää antamasi tiedot järjestelmästä toiseen.'),
          contact
            ? p('Lähetä pyyntösi: ', f.site.business.email ? link(f.site.business.email, `mailto:${f.site.business.email}`) : f.site.business.phone, '.')
            : p('Lähetä pyyntösi rekisterinpitäjälle.'),
          p('Jos katsot, että tietojasi käsitellään lainvastaisesti, voit tehdä valituksen ', link('tietosuojavaltuutetun toimistolle', COMPLAINT_AUTHORITY.fi), '.'),
        ],
      },
    ],
    updated: f.site.privacy.updated ? `Päivitetty ${formatDate(f.site.privacy.updated, 'fi')}.` : '',
  }
}

function english(f: PrivacyFacts): PrivacyNoticeContent {
  const live = f.formDelivery === 'apps-script'
  const embeds = f.site.privacy.embeds
  const contact = f.site.business.email || f.site.business.phone
  const fields = fieldNames(f.formFields)
  const fieldText = fields.length ? `: ${list('en', fields)}` : ', such as your name, contact details and message'

  const collected: PrivacyBlock[] = []
  if (f.formDelivery === 'apps-script') {
    collected.push(p(`When you send the contact form, we process the information you enter${fieldText}. The page the message was sent from and the time of sending are added to the message.`))
  } else if (f.formDelivery === 'demo') {
    collected.push(p('The contact form on this site does not send or store what you type in: it never leaves your browser.'))
  } else if (f.formDelivery === 'disabled') {
    collected.push(p('The contact form on this site is not in use, and no data is processed through it.'))
  }
  collected.push(p('When you contact us by phone or email, we process the information you give us.'))
  collected.push(p('The hosting service of this site (GitHub Pages) logs visitor IP addresses for security purposes.'))

  const purposes: PrivacyBlock[] = [
    p('We process the data to answer enquiries and quote requests and to manage any customer relationship that follows. The legal basis is steps taken at your request before entering into a contract (EU General Data Protection Regulation, Article 6(1)(b)) and, for other enquiries, our legitimate interest in answering them (Article 6(1)(f)).'),
    p(live ? 'Spam prevention and site security are based on our legitimate interest (Article 6(1)(f)).' : 'Site security is based on our legitimate interest (Article 6(1)(f)).'),
  ]
  if (f.analytics) purposes.push(p('Visitor statistics are based on your consent (Article 6(1)(a)). You can withdraw it at any time.'))

  const recipients: Inline[][] = []
  if (live) {
    recipients.push(['Google (Google Apps Script): delivers form messages to our email. ', link("Google's privacy policy", GOOGLE_PRIVACY)])
    recipients.push([
      'Cloudflare (Turnstile): spam protection checks automatically and invisibly that the sender is a person. The protection loads only when you begin filling in the form, and the check runs when you send it. It processes your IP address and technical browser data, not what you type in the form. ',
      link("Cloudflare's Turnstile Privacy Addendum", TURNSTILE_PRIVACY_ADDENDUM),
    ])
  }
  recipients.push(['GitHub (GitHub Pages): hosting of this site. ', link("GitHub's privacy statement", GITHUB_PRIVACY)])
  if (f.analytics) recipients.push(['Google (Google Analytics): visitor statistics, only with your consent. ', link("Google's privacy policy", GOOGLE_PRIVACY)])
  if (embeds.includes('google-maps')) {
    recipients.push(['Google (Google Maps): the map loads only when you open it. Google then processes your IP address and may set cookies. ', link("Google's privacy policy", GOOGLE_PRIVACY)])
  }
  if (embeds.includes('youtube')) {
    recipients.push(['Google (YouTube): the video loads only when you open it. Google then processes your IP address and may set cookies. ', link("Google's privacy policy", GOOGLE_PRIVACY)])
  }

  const cookies: PrivacyBlock[] = [
    p(f.analytics
      ? 'The site uses statistics cookies only if you consent. Your choice is saved in your browser storage, and you can change it at any time.'
      : 'The site itself uses no cookies and stores nothing in your browser.'),
  ]
  if (live) cookies.push(p('The spam protection uses only data that is strictly necessary for it to work.'))
  if (embeds.length) cookies.push(p('Embedded third-party content (such as a map) can set cookies only after you open it.'))

  const decisions: PrivacyBlock[] = [p('We make no automated decisions or profiling with legal or similarly significant effects on you.')]
  if (live) decisions.push(p('The spam protection may automatically block a form submission it considers to come from a bot. You can then contact us by phone or email.'))

  const retention = f.site.privacy.retention.en?.trim()
  return {
    title: 'Privacy notice',
    intro: `This notice explains how ${f.site.business.legalName || f.site.name} processes personal data on this website (EU General Data Protection Regulation, Article 13).`,
    sections: [
      { id: 'controller', heading: 'Controller', blocks: [ul(...controllerLines(f, { id: 'Business ID', email: 'Email', phone: 'Phone' }))] },
      { id: 'data', heading: 'What data we process', blocks: collected },
      { id: 'purpose', heading: 'Purpose and legal basis', blocks: purposes },
      { id: 'recipients', heading: 'Service providers and recipients', blocks: [ul(...recipients), p('We do not disclose data to anyone other than the service providers above unless the law requires it.')] },
      {
        id: 'transfers',
        heading: 'Transfers outside the EU and EEA',
        blocks: [p('The service providers above are US companies, so data may also be processed outside the EU and EEA. Transfers rely on the EU–US Data Privacy Framework or the European Commission’s standard contractual clauses.')],
      },
      {
        id: 'retention',
        heading: 'Retention',
        blocks: [
          p(retention || 'We keep enquiries only as long as they are needed to handle them and any customer relationship that follows.'),
          p('Service providers keep technical logs according to their own policies.'),
        ],
      },
      { id: 'cookies', heading: 'Cookies', blocks: cookies },
      { id: 'automated-decisions', heading: 'Automated decision-making', blocks: decisions },
      {
        id: 'rights',
        heading: 'Your rights',
        blocks: [
          p('You have the right to know what data about you is processed and to get a copy, to have incorrect data corrected, to request erasure or restriction of processing, to object to processing based on legitimate interest, and to move data you have provided to another service.'),
          contact
            ? p('Send your request to: ', f.site.business.email ? link(f.site.business.email, `mailto:${f.site.business.email}`) : f.site.business.phone, '.')
            : p('Send your request to the controller.'),
          p('If you think your data is processed unlawfully, you can lodge a complaint with the ', link('Office of the Data Protection Ombudsman', COMPLAINT_AUTHORITY.en), '.'),
        ],
      },
    ],
    updated: f.site.privacy.updated ? `Updated ${formatDate(f.site.privacy.updated, 'en')}.` : '',
  }
}

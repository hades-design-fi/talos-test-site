/**
 * UI strings used by the core primitives (skip link, forms, route announcer, external links).
 * Projects may override any of them; page content is never stored here.
 */
import type { Localized } from './locales'

export const strings = {
  skipLink: { fi: 'Siirry sisältöön', en: 'Skip to content' },
  homeLinkSuffix: { fi: 'etusivulle', en: 'home page' },
  newTab: { fi: '(avautuu uuteen välilehteen)', en: '(opens in a new tab)' },
  formErrorHeading: { fi: 'Tarkista seuraavat kohdat:', en: 'Please check the following:' },
  formSubmitting: { fi: 'Lähetetään…', en: 'Sending…' },
  /** Mandatory demo wording (Master Prompt §11). Never replace it with a fake confirmation. */
  formDemo: { fi: 'Demoversio – viestiä ei lähetetty.', en: 'Demo version – the message was not sent.' },
  formSuccess: { fi: 'Kiitos! Viestisi on vastaanotettu.', en: 'Thank you! Your message has been received.' },
  formNotConfigured: {
    fi: 'Lomake ei ole vielä käytössä. Ota yhteyttä sähköpostitse tai puhelimitse.',
    en: 'The form is not in use yet. Please contact us by email or phone.',
  },
  formSpam: {
    fi: 'Roskapostisuodatin esti viestin. Yritä uudelleen tai ota yhteyttä sähköpostitse.',
    en: 'Our spam filter blocked the message. Please try again or contact us by email.',
  },
  formCaptchaUnavailable: {
    fi: 'Roskapostisuojaus ei latautunut (esimerkiksi selaimen estolaajennuksen vuoksi). Yritä uudelleen tai ota yhteyttä sähköpostitse.',
    en: 'The spam protection could not load (for example because of a content blocker). Please try again or contact us by email.',
  },
  formRateLimited: {
    fi: 'Liian monta viestiä lyhyessä ajassa. Yritä hetken kuluttua uudelleen.',
    en: 'Too many messages in a short time. Please try again in a moment.',
  },
  formTimeout: {
    fi: 'Yhteys aikakatkaistiin. Tarkista verkkoyhteys ja yritä uudelleen.',
    en: 'The connection timed out. Please check your connection and try again.',
  },
  formValidationServer: { fi: 'Tarkista lomakkeen tiedot ja yritä uudelleen.', en: 'Please check the form and try again.' },
  formGenericError: {
    fi: 'Viestin lähetys ei onnistunut. Yritä hetken kuluttua uudelleen tai ota yhteyttä sähköpostitse.',
    en: 'The message could not be sent. Please try again in a moment or contact us by email.',
  },
  fieldRequired: { fi: 'Täytä kenttä: {label}.', en: 'Please fill in: {label}.' },
  fieldChoose: { fi: 'Valitse vaihtoehto: {label}.', en: 'Please choose: {label}.' },
  fieldConfirm: { fi: 'Vahvista: {label}.', en: 'Please confirm: {label}.' },
  fieldEmail: { fi: 'Tarkista sähköpostiosoite (esim. nimi@yritys.fi).', en: 'Please check the email address (e.g. name@company.com).' },
  fieldPhone: { fi: 'Tarkista puhelinnumero (esim. 040 123 4567).', en: 'Please check the phone number (e.g. +358 40 123 4567).' },
  fieldTooShort: { fi: '{label}: vähintään {n} merkkiä.', en: '{label}: at least {n} characters.' },
  fieldTooLong: { fi: '{label}: enintään {n} merkkiä.', en: '{label}: at most {n} characters.' },
  fieldInvalidOption: { fi: 'Valitse vaihtoehto listasta: {label}.', en: 'Please choose an option from the list: {label}.' },
  honeypotLabel: { fi: 'Jätä tämä kenttä tyhjäksi', en: 'Leave this field empty' },
} satisfies Record<string, Localized>

export type StringKey = keyof typeof strings

/** Fill {placeholders} in a string. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
}

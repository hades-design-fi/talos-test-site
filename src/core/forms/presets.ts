/**
 * The Hermes simple contact form (Hermes §8): Nimi*, Sähköposti*, Puhelinnumero (optional),
 * Viesti*. No service selection, conditional categories, dates, uploads or steps.
 * Apollo/Zeus forms are designed per customer – see src/examples/multipage/inquiry-form.ts for
 * the advanced pattern (service selection + conditional fields).
 */
import type { LocaleCode } from '../i18n/locales'
import type { FormSpec } from './types'

const labels = {
  fi: { name: 'Nimi', email: 'Sähköposti', phone: 'Puhelinnumero', message: 'Viesti' },
  en: { name: 'Name', email: 'Email', phone: 'Phone number', message: 'Message' },
} satisfies Record<LocaleCode, Record<string, string>>

export function contactForm(locale: LocaleCode = 'fi'): FormSpec {
  const l = labels[locale]
  return {
    id: 'contact',
    fields: [
      { name: 'name', label: l.name, type: 'text', required: true, minLength: 2, maxLength: 80, autoComplete: 'name' },
      { name: 'email', label: l.email, type: 'email', required: true, maxLength: 120, autoComplete: 'email' },
      { name: 'phone', label: l.phone, type: 'tel', maxLength: 30, autoComplete: 'tel' },
      { name: 'message', label: l.message, type: 'textarea', required: true, minLength: 10, maxLength: 2000 },
    ],
  }
}

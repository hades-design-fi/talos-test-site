/**
 * STARTER EXAMPLE – advanced Apollo/Zeus inquiry form pattern with synthetic options.
 * Real forms are designed per customer: the fields, categories and conditions come from the
 * company research and conversion strategy, never from this example.
 */
import type { LocaleCode } from '../../core/i18n/locales'
import type { FormSpec } from '../../core/forms/types'

const t = {
  fi: {
    service: 'Mitä asia koskee?',
    a: 'Esimerkkipalvelu A',
    b: 'Esimerkkipalvelu B',
    other: 'Muu asia',
    details: 'Kuvaile tarpeesi lyhyesti',
    name: 'Nimi',
    company: 'Yritys',
    email: 'Sähköposti',
    phone: 'Puhelinnumero',
    message: 'Viesti',
  },
  en: {
    service: 'What is it about?',
    a: 'Example service A',
    b: 'Example service B',
    other: 'Something else',
    details: 'Describe your need briefly',
    name: 'Name',
    company: 'Company',
    email: 'Email',
    phone: 'Phone number',
    message: 'Message',
  },
} satisfies Record<LocaleCode, Record<string, string>>

export function inquiryForm(locale: LocaleCode = 'fi'): FormSpec {
  const l = t[locale]
  return {
    id: 'inquiry',
    fields: [
      {
        name: 'service',
        label: l.service,
        type: 'radio',
        required: true,
        options: [
          { value: 'palvelu-a', label: l.a },
          { value: 'palvelu-b', label: l.b },
          { value: 'muu', label: l.other },
        ],
      },
      // Conditional field: only shown, validated and sent when "Muu asia" is chosen.
      { name: 'details', label: l.details, type: 'text', required: true, maxLength: 200, showWhen: (v) => v.service === 'muu' },
      { name: 'name', label: l.name, type: 'text', required: true, minLength: 2, maxLength: 80, autoComplete: 'name' },
      { name: 'company', label: l.company, type: 'text', maxLength: 100, autoComplete: 'organization' },
      { name: 'email', label: l.email, type: 'email', required: true, maxLength: 120, autoComplete: 'email' },
      { name: 'phone', label: l.phone, type: 'tel', maxLength: 30, autoComplete: 'tel' },
      { name: 'message', label: l.message, type: 'textarea', minLength: 10, maxLength: 2000 },
    ],
  }
}

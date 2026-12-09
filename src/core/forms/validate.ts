/**
 * Client-side validation. It improves the experience only – the backend (apps-script/Code.js)
 * validates everything again. The patterns below are identical to Code.js.
 */
import type { LocaleCode } from '../i18n/locales'
import { format, strings } from '../i18n/strings'
import type { FieldErrors, FieldSpec, FieldType, FormSpec, FormValues } from './types'

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const PHONE_RE = /^[+\d][\d\s()-]{5,}$/

/** Default maximum lengths. Mirror them in apps-script/Site.js (the sync test checks this). */
export const DEFAULT_MAX_LENGTH: Record<FieldType, number> = {
  text: 200,
  email: 120,
  tel: 30,
  textarea: 3000,
  select: 200,
  radio: 200,
  checkbox: 10,
}

export const maxLengthOf = (field: FieldSpec) => field.maxLength ?? DEFAULT_MAX_LENGTH[field.type]

export const isFieldVisible = (field: FieldSpec, values: FormValues) => !field.showWhen || field.showWhen(values)

/** Single-line values lose line breaks, like on the backend. */
export function cleanValue(field: FieldSpec, raw: string | undefined): string {
  const value = (raw ?? '').trim()
  return field.type === 'textarea' ? value : value.replace(/[\r\n]+/g, ' ')
}

export function validateField(field: FieldSpec, raw: string | undefined, locale: LocaleCode): string | null {
  const value = cleanValue(field, raw)
  // "Mitä asia koskee?" → "…: Mitä asia koskee." (no double punctuation in the message templates)
  const label = field.label.replace(/[\s.?!:;]+$/, '')
  const t = (key: keyof typeof strings, extra: Record<string, string | number> = {}) =>
    format(strings[key][locale], { label, ...extra })

  if (!value) {
    if (!field.required) return null
    if (field.messages?.required) return field.messages.required
    if (field.type === 'checkbox') return t('fieldConfirm')
    return field.type === 'select' || field.type === 'radio' ? t('fieldChoose') : t('fieldRequired')
  }
  if (field.type === 'email' && !EMAIL_RE.test(value)) return field.messages?.invalid ?? t('fieldEmail')
  if (field.type === 'tel' && !PHONE_RE.test(value)) return field.messages?.invalid ?? t('fieldPhone')
  if (field.options && !field.options.some((o) => o.value === value)) return field.messages?.invalid ?? t('fieldInvalidOption')
  if (field.minLength && value.length < field.minLength) return t('fieldTooShort', { n: field.minLength })
  const max = maxLengthOf(field)
  if (value.length > max) return t('fieldTooLong', { n: max })
  return null
}

/** Errors of the currently visible fields, in field order. Empty object = valid. */
export function validateForm(spec: FormSpec, values: FormValues, locale: LocaleCode): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of spec.fields) {
    if (!isFieldVisible(field, values)) continue
    const error = validateField(field, values[field.name], locale)
    if (error) errors[field.name] = error
  }
  return errors
}

/** The values that are sent: visible fields only (hidden conditional fields are dropped), cleaned. */
export function visiblePayload(spec: FormSpec, values: FormValues): FormValues {
  const payload: FormValues = {}
  for (const field of spec.fields) {
    if (isFieldVisible(field, values)) payload[field.name] = cleanValue(field, values[field.name])
  }
  return payload
}

export function initialValues(spec: FormSpec, overrides: Partial<FormValues> = {}): FormValues {
  const values: FormValues = {}
  for (const field of spec.fields) values[field.name] = overrides[field.name] ?? ''
  return values
}

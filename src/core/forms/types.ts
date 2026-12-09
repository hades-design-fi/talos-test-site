import type { LocaleCode } from '../i18n/locales'

export type FieldType = 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'radio' | 'checkbox'

/** Form values by field name. Checkboxes use "true" / "". */
export type FormValues = Record<string, string>

export interface FieldOption {
  value: string
  label: string
}

export interface FieldSpec {
  /** Payload key – must match the backend field key (apps-script/Site.js). */
  name: string
  /** Visible label; also used in the error summary. */
  label: string
  type: FieldType
  required?: boolean
  minLength?: number
  /** Defaults per type (DEFAULT_MAX_LENGTH). Keep identical to apps-script/Site.js. */
  maxLength?: number
  options?: readonly FieldOption[]
  autoComplete?: string
  /** Conditional field: shown, validated and sent only when this returns true. */
  showWhen?: (values: FormValues) => boolean
  /** Field-specific messages override the generic ones. */
  messages?: { required?: string; invalid?: string }
}

export interface FormSpec {
  /** Form id (data-form attribute, analytics). */
  id: string
  fields: readonly FieldSpec[]
}

export type FieldErrors = Record<string, string>

export interface SubmitRequest {
  formId: string
  /** Visible fields only, trimmed. */
  values: FormValues
  /** Honeypot value – real visitors never fill it. */
  honeypot: string
  /** Milliseconds since the form was shown (bots submit instantly). */
  elapsedMs: number
  /** Path of the page the form was sent from (no query string). */
  page: string
  locale: LocaleCode
}

export type FormErrorCode =
  | 'not-configured'
  | 'captcha-unavailable'
  | 'captcha'
  | 'validation'
  | 'rate-limit'
  | 'server'
  | 'bad-request'
  | 'timeout'
  | 'network'
  | 'http'

/**
 * success = a real backend confirmed delivery with { ok: true }.
 * demo    = demo mode: nothing was sent or stored (never presented as delivered).
 */
export type SubmitOutcome =
  | { type: 'success'; message: string }
  | { type: 'demo'; message: string }
  | { type: 'error'; code: FormErrorCode; message: string }

export interface FormTransport {
  kind: 'demo' | 'apps-script' | 'disabled'
  /** Called once when the visitor starts filling in the form (e.g. load the spam protection). */
  prepare?(locale: LocaleCode): void
  submit(request: SubmitRequest): Promise<SubmitOutcome>
}

export type FormStatus =
  | { type: 'idle'; message: '' }
  | { type: 'submitting'; message: string }
  | SubmitOutcome

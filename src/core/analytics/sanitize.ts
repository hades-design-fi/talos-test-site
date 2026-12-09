/**
 * Analytics events must never contain personal data (Master Prompt §15, Zeus §6). The sanitiser
 * is a safety net, not a licence to pass raw form data: only send ids, labels and counts.
 */
export type EventParams = Record<string, string | number | boolean>

const PERSONAL_KEY = /(name|nimi|email|e-mail|sahkoposti|sähköposti|phone|puhelin|tel|address|osoite|message|viesti|ssn|hetu)/i
const EMAIL_LIKE = /[^\s@]+@[^\s@]+/
const PHONE_LIKE = /(\+?\d[\d\s()-]{6,}\d)/

export function sanitizeParams(params: EventParams = {}): EventParams {
  const clean: EventParams = {}
  for (const [key, value] of Object.entries(params)) {
    if (PERSONAL_KEY.test(key)) continue
    if (typeof value === 'string') {
      if (EMAIL_LIKE.test(value) || PHONE_LIKE.test(value)) continue
      clean[key] = value.slice(0, 100)
    } else {
      clean[key] = value
    }
  }
  return clean
}

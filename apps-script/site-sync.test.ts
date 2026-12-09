/**
 * The backend (apps-script/Site.js) must accept exactly what the frontend form sends: same keys,
 * required flags, length limits, value types and options. Fails when the two drift apart.
 */
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { expect, it } from 'vitest'
import { site } from '../site.config'
import { maxLengthOf } from '../src/core/forms/validate'
import { forms } from '../src/forms'

interface BackendField {
  key: string
  required?: boolean
  min?: number
  max?: number
  type?: string
  options?: Record<string, string>
}

const context: { SITE?: { formId: string; captchaAction: string; fields: BackendField[] } } = {}
vm.createContext(context)
vm.runInContext(`${readFileSync('apps-script/Site.js', 'utf8')}\nthis.SITE = SITE`, context)
const SITE = context.SITE!

const backendType = (type: string) => ({ email: 'email', tel: 'phone', textarea: 'long' })[type]

it('Site.js serves a form registered in src/forms.ts', () => {
  expect(Object.keys(forms)).toContain(SITE.formId)
})

it('Site.js fields mirror the frontend form', () => {
  const spec = forms[SITE.formId]
  const expected = spec.fields.map((f) => ({
    key: f.name,
    // Conditional fields can be absent, so the backend treats them as optional.
    required: Boolean(f.required && !f.showWhen),
    min: f.minLength,
    max: maxLengthOf(f),
    type: backendType(f.type),
    options: f.options?.map((o) => o.value),
  }))
  const actual = SITE.fields.map((f) => ({
    key: f.key,
    required: Boolean(f.required),
    min: f.min,
    max: f.max ?? 500,
    type: f.type,
    options: f.options ? Object.keys(f.options) : undefined,
  }))
  expect(actual).toEqual(expected)
})

it('the Turnstile action matches site.config.ts and is a valid Turnstile action', () => {
  expect(SITE.captchaAction).toBe(site.forms.captchaAction)
  expect(site.forms.captchaAction).toMatch(/^[A-Za-z0-9_-]{1,32}$/)
})

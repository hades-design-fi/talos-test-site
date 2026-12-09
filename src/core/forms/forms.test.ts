import { describe, expect, it, vi } from 'vitest'
import { strings } from '../i18n/strings'
import { createAppsScriptTransport } from './apps-script'
import { contactForm } from './presets'
import { demoTransport, disabledTransport, productionTransport } from './transport'
import type { FormSpec, SubmitRequest } from './types'
import { initialValues, validateForm, visiblePayload } from './validate'

const spec: FormSpec = {
  id: 'test',
  fields: [
    { name: 'topic', label: 'Aihe', type: 'radio', required: true, options: [{ value: 'a', label: 'A' }, { value: 'muu', label: 'Muu' }] },
    { name: 'details', label: 'Tarkenna', type: 'text', required: true, showWhen: (v) => v.topic === 'muu' },
    { name: 'name', label: 'Nimi', type: 'text', required: true, minLength: 2, maxLength: 10 },
    { name: 'email', label: 'Sähköposti', type: 'email', required: true },
    { name: 'phone', label: 'Puhelin', type: 'tel' },
    { name: 'ok', label: 'Hyväksyn', type: 'checkbox', required: true },
    { name: 'note', label: 'Viesti', type: 'textarea' },
  ],
}

describe('validateForm', () => {
  it('reports required fields with type-specific wording', () => {
    const errors = validateForm(spec, initialValues(spec), 'fi')
    expect(errors).toEqual({
      topic: 'Valitse vaihtoehto: Aihe.',
      name: 'Täytä kenttä: Nimi.',
      email: 'Täytä kenttä: Sähköposti.',
      ok: 'Vahvista: Hyväksyn.',
    })
  })

  it('never doubles punctuation when a label is a question', () => {
    const question: FormSpec = { id: 'q', fields: [{ name: 'topic', label: 'Mitä asia koskee?', type: 'select', required: true, options: [{ value: 'a', label: 'A' }] }] }
    expect(validateForm(question, { topic: '' }, 'fi').topic).toBe('Valitse vaihtoehto: Mitä asia koskee.')
  })

  it('checks formats, options and lengths (same patterns as the backend)', () => {
    const errors = validateForm(spec, { topic: 'x', name: 'A', email: 'a@b', phone: 'abc', ok: 'true', note: '' }, 'fi')
    expect(errors.topic).toBe('Valitse vaihtoehto listasta: Aihe.')
    expect(errors.name).toBe('Nimi: vähintään 2 merkkiä.')
    expect(errors.email).toBe(strings.fieldEmail.fi)
    expect(errors.phone).toBe(strings.fieldPhone.fi)
    expect(validateForm(spec, { topic: 'a', name: 'Liian pitkä nimi', email: 'a@b.fi', ok: 'true' }, 'fi').name).toBe('Nimi: enintään 10 merkkiä.')
    expect(validateForm(spec, { topic: 'a', name: 'Testi', email: 'a@b.fi', phone: '+358 40 123 4567', ok: 'true' }, 'en')).toEqual({})
  })

  it('validates and sends conditional fields only while they are shown', () => {
    const values = { topic: 'a', details: 'piilotettu', name: 'Testi', email: 'a@b.fi', phone: '', ok: 'true', note: ' rivi\n rivi ' }
    expect(validateForm(spec, { ...values, topic: 'muu', details: '' }, 'fi')).toEqual({ details: 'Täytä kenttä: Tarkenna.' })
    const payload = visiblePayload(spec, values)
    expect(payload).not.toHaveProperty('details')
    expect(payload.note).toBe('rivi\n rivi')
    expect(visiblePayload(spec, { ...values, name: ' Testi\nNimi ' }).name).toBe('Testi Nimi')
  })

  it('the Hermes preset has exactly name, email, optional phone and message', () => {
    const fields = contactForm('fi').fields
    expect(fields.map((f) => `${f.name}:${f.type}:${f.required ? 'req' : 'opt'}`)).toEqual(['name:text:req', 'email:email:req', 'phone:tel:opt', 'message:textarea:req'])
  })
})

const request: SubmitRequest = { formId: 'contact', values: { name: 'Testi', email: 'a@b.fi' }, honeypot: '', elapsedMs: 4000, page: '/yhteys', locale: 'fi' }

describe('transports', () => {
  it('demo transport never touches the network and never claims delivery', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await expect(demoTransport.submit(request)).resolves.toEqual({ type: 'demo', message: 'Demoversio – viestiä ei lähetetty.' })
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('production without endpoint or site key is disabled, not silently sending', async () => {
    expect(productionTransport('', 'key', 'contact')).toBe(disabledTransport)
    expect(productionTransport('https://script.google.com/x', '', 'contact')).toBe(disabledTransport)
    await expect(disabledTransport.submit(request)).resolves.toMatchObject({ type: 'error', code: 'not-configured' })
    expect(productionTransport('https://script.google.com/x', 'key', 'contact').kind).toBe('apps-script')
  })

  const transport = (response: unknown, init: { ok?: boolean } = {}) => {
    const fetchImpl = vi.fn(async () => ({ ok: init.ok ?? true, json: async () => response }) as Response)
    const t = createAppsScriptTransport({ endpoint: 'https://script.google.com/x', siteKey: 'k', captchaAction: 'contact', fetchImpl, getToken: async () => 'tok', preload: async () => undefined })
    return { t, fetchImpl }
  }

  it('apps-script: sends a CORS-simple text/plain JSON request with token, honeypot and timing', async () => {
    const { t, fetchImpl } = transport({ ok: true })
    await expect(t.submit(request)).resolves.toEqual({ type: 'success', message: strings.formSuccess.fi })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://script.google.com/x')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'Content-Type': 'text/plain;charset=utf-8' })
    expect(init).not.toHaveProperty('mode')
    expect(JSON.parse(init.body as string)).toEqual({ name: 'Testi', email: 'a@b.fi', website: '', elapsed: 4000, page: '/yhteys', form: 'contact', token: 'tok' })
  })

  it('apps-script: only { ok: true } counts as delivered', async () => {
    expect(await transport({ ok: false, error: 'captcha' }).t.submit(request)).toMatchObject({ type: 'error', code: 'captcha', message: strings.formSpam.fi })
    expect(await transport({ ok: false, error: 'rate-limit' }).t.submit(request)).toMatchObject({ code: 'rate-limit' })
    expect(await transport({ ok: false, error: 'something-new' }).t.submit(request)).toMatchObject({ code: 'http' })
    expect(await transport(null).t.submit(request)).toMatchObject({ type: 'error', code: 'http' })
    expect(await transport({ ok: true }, { ok: false }).t.submit(request)).toMatchObject({ type: 'error' })
  })

  it('apps-script: network errors, timeouts and blocked spam protection give helpful errors', async () => {
    const failing = createAppsScriptTransport({ endpoint: 'x', siteKey: 'k', captchaAction: 'c', getToken: async () => 'tok', fetchImpl: async () => Promise.reject(new TypeError('offline')) })
    expect(await failing.submit(request)).toMatchObject({ code: 'network' })
    const slow = createAppsScriptTransport({
      endpoint: 'x',
      siteKey: 'k',
      captchaAction: 'c',
      timeoutMs: 20,
      getToken: async () => 'tok',
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))),
    })
    expect(await slow.submit(request)).toMatchObject({ code: 'timeout', message: strings.formTimeout.fi })
    const blocked = createAppsScriptTransport({ endpoint: 'x', siteKey: 'k', captchaAction: 'c', getToken: async () => Promise.reject(new Error('blocked')) })
    expect(await blocked.submit({ ...request, locale: 'en' })).toMatchObject({ code: 'captcha-unavailable', message: strings.formCaptchaUnavailable.en })
  })
})

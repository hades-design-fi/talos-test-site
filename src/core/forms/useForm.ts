import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { track } from '../analytics'
import { useIsClient } from '../hooks/useIsClient'
import { strings } from '../i18n/strings'
import { useLocale } from '../routing/hooks'
import { site } from '../runtime'
import { demoTransport, productionTransport } from './transport'
import type { FieldErrors, FormSpec, FormStatus, FormTransport, FormValues } from './types'
import { initialValues, isFieldVisible, maxLengthOf, validateForm, visiblePayload } from './validate'

/**
 * The transport for this build (demo builds can never send anything). The compile-time constant
 * is compared directly so the production transport is removed from demo bundles entirely.
 */
export function getTransport(): FormTransport {
  if (__SITE_MODE__ !== 'production') return demoTransport
  return productionTransport(__FORM_ENDPOINT__, __TURNSTILE_SITE_KEY__, site.forms.captchaAction)
}

/**
 * How this build delivers form messages – the privacy notice describes exactly this:
 * demo = nothing leaves the browser; disabled = production without a backend; apps-script = live.
 */
export const formDelivery: FormTransport['kind'] =
  __SITE_MODE__ !== 'production' ? 'demo' : __FORM_ENDPOINT__ && __TURNSTILE_SITE_KEY__ ? 'apps-script' : 'disabled'

export const fieldId = (formId: string, name: string) => `${formId}-${name}`
export const errorId = (formId: string, name: string) => `${formId}-${name}-error`

/**
 * Headless form logic: values, validation, accessible error handling, duplicate-submission
 * protection and delivery through the build's transport. The markup and styling are designed per
 * project; spread the returned props onto your own elements:
 *
 *   const form = useForm(contactForm('fi'))
 *   <form {...form.formProps}>
 *     <ErrorSummary form={form} />
 *     <label htmlFor={form.ids.name}>Nimi *</label>
 *     <input {...form.input('name')} /> <FieldError form={form} name="name" />
 *     …
 *     <Honeypot form={form} />
 *     <button {...form.submitProps}>Lähetä</button>
 *     <FormStatusMessage form={form} />
 *   </form>
 */
export function useForm(spec: FormSpec, options: { initialValues?: Partial<FormValues>; transport?: FormTransport } = {}) {
  const locale = useLocale()
  const hydrated = useIsClient()
  const transport = useMemo(() => options.transport ?? getTransport(), [options.transport])
  const [values, setValues] = useState<FormValues>(() => initialValues(spec, options.initialValues))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<FormStatus>({ type: 'idle', message: '' })
  const [honeypot, setHoneypot] = useState('')
  const [focus, setFocus] = useState<{ target: 'summary' | 'status'; n: number } | null>(null)
  const submitting = useRef(false)
  const started = useRef(false)
  const shownAt = useRef(0)
  const summaryEl = useRef<HTMLDivElement | null>(null)
  const statusEl = useRef<HTMLDivElement | null>(null)
  const bindSummary = useCallback((el: HTMLDivElement | null) => {
    summaryEl.current = el
  }, [])
  const bindStatus = useCallback((el: HTMLDivElement | null) => {
    statusEl.current = el
  }, [])

  useEffect(() => {
    shownAt.current = Date.now()
  }, [])

  // Move focus after the error summary / status message has rendered.
  useEffect(() => {
    if (!focus) return
    const el = focus.target === 'summary' ? summaryEl.current : statusEl.current
    el?.focus()
  }, [focus])

  const fieldsByName = useMemo(() => new Map(spec.fields.map((f) => [f.name, f])), [spec])
  const visibleFields = spec.fields.filter((f) => isFieldVisible(f, values))

  function setValue(name: string, value: string) {
    if (!started.current) {
      started.current = true
      track('form_start', { form: spec.id })
      transport.prepare?.(locale)
    }
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => {
      if (!(name in e)) return e
      const next = { ...e }
      delete next[name]
      return next
    })
  }

  function common(name: string) {
    const field = fieldsByName.get(name)
    if (!field) throw new Error(`Unknown field "${name}" in form "${spec.id}"`)
    const error = errors[name]
    return {
      field,
      props: {
        id: fieldId(spec.id, name),
        name,
        required: field.required || undefined,
        'aria-invalid': error ? (true as const) : undefined,
        'aria-describedby': error ? errorId(spec.id, name) : undefined,
        autoComplete: field.autoComplete,
        'data-field': field.type,
      },
    }
  }

  /** Props for <input>, <textarea> or <select> of a field (radio: use option()). */
  function input(name: string) {
    const { field, props } = common(name)
    const onChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
      const target = e.target as HTMLInputElement
      setValue(name, field.type === 'checkbox' ? (target.checked ? 'true' : '') : target.value)
    }
    if (field.type === 'checkbox') return { ...props, type: 'checkbox', checked: values[name] === 'true', onChange }
    if (field.type === 'select') return { ...props, value: values[name] ?? '', onChange }
    const type = field.type === 'textarea' || field.type === 'radio' ? undefined : field.type
    return { ...props, type, value: values[name] ?? '', onChange, maxLength: maxLengthOf(field) }
  }

  /** Props for one radio button of a radio-group field. */
  function option(name: string, value: string) {
    const { props } = common(name)
    return {
      ...props,
      id: `${props.id}-${value}`,
      type: 'radio' as const,
      value,
      checked: values[name] === value,
      onChange: () => setValue(name, value),
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return // duplicate-submission guard (synchronous)
    const found = validateForm(spec, values, locale)
    if (Object.keys(found).length) {
      setErrors(found)
      setStatus({ type: 'idle', message: '' })
      setFocus((f) => ({ target: 'summary', n: (f?.n ?? 0) + 1 }))
      track('form_validation_error', { form: spec.id, fields: Object.keys(found).length })
      return
    }
    submitting.current = true
    setErrors({})
    setStatus({ type: 'submitting', message: strings.formSubmitting[locale] })
    try {
      const outcome = await transport.submit({
        formId: spec.id,
        values: visiblePayload(spec, values),
        honeypot,
        elapsedMs: Date.now() - (shownAt.current || Date.now()),
        page: window.location.pathname,
        locale,
      })
      setStatus(outcome)
      if (outcome.type === 'success') {
        setValues(initialValues(spec))
        track('form_submit_success', { form: spec.id })
      }
      setFocus((f) => ({ target: 'status', n: (f?.n ?? 0) + 1 }))
    } finally {
      submitting.current = false
    }
  }

  const isSubmitting = status.type === 'submitting'
  const ids = Object.fromEntries(spec.fields.map((f) => [f.name, fieldId(spec.id, f.name)])) as Record<string, string>

  return {
    spec,
    values,
    errors,
    status,
    isSubmitting,
    /** Fields whose showWhen condition currently holds (render only these). */
    visibleFields,
    isVisible: (name: string) => visibleFields.some((f) => f.name === name),
    ids,
    input,
    option,
    setValue,
    /** Error summary entries in field order. */
    errorList: visibleFields.filter((f) => errors[f.name]).map((f) => ({ name: f.name, id: fieldId(spec.id, f.name), message: errors[f.name] })),
    honeypot: { value: honeypot, onChange: (e: ChangeEvent<HTMLInputElement>) => setHoneypot(e.target.value) },
    /** Callback refs for the error summary and the status message (focus management). */
    bindSummary,
    bindStatus,
    transportKind: transport.kind,
    formProps: {
      onSubmit: handleSubmit,
      noValidate: true,
      'data-form': spec.id,
      'data-form-transport': transport.kind,
      'aria-busy': isSubmitting || undefined,
    },
    /** Disabled until hydrated (no premature native submit) and while sending. */
    submitProps: { type: 'submit' as const, disabled: !hydrated || isSubmitting, 'data-hydrated': hydrated ? 'true' : 'false' },
  }
}

export type FormController = ReturnType<typeof useForm>

/**
 * Unstyled, accessible form parts for useForm(). Pass classNames to style them; the markup
 * contract (roles, ids, focus handling) is what the generic tests rely on.
 */
import type { MouseEvent, ReactNode } from 'react'
import { useStrings } from '../routing/hooks'
import { errorId, type FormController } from './useForm'

/** List of errors after a failed submit; receives focus and links to each field. */
export function ErrorSummary({ form, className, heading }: { form: FormController; className?: string; heading?: ReactNode }) {
  const t = useStrings()
  const { errorList, bindSummary } = form
  if (!errorList.length) return null
  const jump = (id: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    // A native #fragment would be handled as a router navigation – focus the field directly.
    e.preventDefault()
    const field = document.getElementById(id) ?? document.querySelector<HTMLElement>(`[id^="${id}-"]`)
    field?.focus()
  }
  return (
    <div ref={bindSummary} role="alert" tabIndex={-1} className={className} data-error-summary="">
      <p>{heading ?? t('formErrorHeading')}</p>
      <ul>
        {errorList.map((e) => (
          <li key={e.name}>
            <a href={`#${e.id}`} onClick={jump(e.id)}>
              {e.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Inline error of one field, referenced by the field's aria-describedby. */
export function FieldError({ form, name, className }: { form: FormController; name: string; className?: string }) {
  const message = form.errors[name]
  if (!message) return null
  return (
    <p id={errorId(form.spec.id, name)} className={className} data-field-error="">
      {message}
    </p>
  )
}

/**
 * Result of a submission. Always rendered (empty while idle) so screen readers track it; receives
 * focus when a result arrives. data-form-status = idle | submitting | success | demo | error.
 */
export function FormStatusMessage({ form, className }: { form: FormController; className?: string }) {
  const { status, bindStatus } = form
  return (
    <div ref={bindStatus} role="status" tabIndex={-1} className={className} data-form-status={status.type}>
      {status.message}
    </div>
  )
}

/** Spam trap: hidden from people and assistive technology; bots that fill it are dropped silently. */
export function Honeypot({ form }: { form: FormController }) {
  const t = useStrings()
  return (
    <div className="hp-field" aria-hidden="true">
      <label>
        {t('honeypotLabel')}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.honeypot.value} onChange={form.honeypot.onChange} />
      </label>
    </div>
  )
}

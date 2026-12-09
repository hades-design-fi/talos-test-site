/**
 * STARTER TEST INTERFACE – renders any FormSpec with plain markup to exercise useForm and the
 * accessible form parts. Real forms get their own layout and design per customer.
 */
import { ErrorSummary, FieldError, FormStatusMessage, Honeypot } from '../core/forms/components'
import type { FieldSpec, FormSpec } from '../core/forms/types'
import { useForm, type FormController } from '../core/forms/useForm'
import { useLocale } from '../core/routing/hooks'

const inputClass = 'mt-1 block w-full rounded border border-neutral-500 px-3 py-2 aria-[invalid=true]:border-red-700'

function Field({ form, field, optional }: { form: FormController; field: FieldSpec; optional: string }) {
  const mark = field.required ? ' *' : ` (${optional})`
  const error = <FieldError form={form} name={field.name} className="mt-1 text-sm font-medium text-red-800" />

  if (field.type === 'radio') {
    return (
      <fieldset>
        <legend className="font-medium">
          {field.label}
          {mark}
        </legend>
        <div className="mt-2 space-y-1">
          {field.options?.map((o) => (
            <label key={o.value} className="flex items-center gap-2">
              <input {...form.option(field.name, o.value)} />
              {o.label}
            </label>
          ))}
        </div>
        {error}
      </fieldset>
    )
  }
  if (field.type === 'checkbox') {
    return (
      <div>
        <label className="flex items-center gap-2">
          <input {...form.input(field.name)} />
          {field.label}
          {mark}
        </label>
        {error}
      </div>
    )
  }
  return (
    <div>
      <label htmlFor={form.ids[field.name]} className="font-medium">
        {field.label}
        {mark}
      </label>
      {field.type === 'textarea' ? (
        <textarea {...form.input(field.name)} rows={5} className={inputClass} />
      ) : field.type === 'select' ? (
        <select {...form.input(field.name)} className={inputClass}>
          <option value="">–</option>
          {field.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input {...form.input(field.name)} className={inputClass} />
      )}
      {error}
    </div>
  )
}

export function ExampleForm({ spec, submitLabel }: { spec: FormSpec; submitLabel: string }) {
  const form = useForm(spec)
  const fi = useLocale() === 'fi'
  return (
    <form {...form.formProps} className="max-w-xl space-y-5">
      <ErrorSummary form={form} className="rounded border-2 border-red-700 p-4 text-red-900 [&_a]:underline" />
      <p className="text-sm text-neutral-700">{fi ? 'Tähdellä (*) merkityt kentät ovat pakollisia.' : 'Fields marked with an asterisk (*) are required.'}</p>
      {form.visibleFields.map((field) => (
        <Field key={field.name} form={form} field={field} optional={fi ? 'vapaaehtoinen' : 'optional'} />
      ))}
      <Honeypot form={form} />
      <button {...form.submitProps} className="rounded bg-neutral-900 px-5 py-3 font-semibold text-white disabled:opacity-60">
        {form.isSubmitting ? (fi ? 'Lähetetään…' : 'Sending…') : submitLabel}
      </button>
      <FormStatusMessage form={form} className="font-medium" />
    </form>
  )
}

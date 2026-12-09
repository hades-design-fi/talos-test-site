/**
 * STARTER TEST INTERFACE – the privacy notice page. A real project designs its own page around
 * <PrivacyNotice> (heading, layout, typography) and passes all of its forms.
 */
import { PrivacyNotice, usePrivacyNotice } from '../core/privacy/PrivacyNotice'
import { forms } from '../forms'

const allForms = Object.values(forms)

export function ExamplePrivacy() {
  const notice = usePrivacyNotice(allForms)
  return (
    <section className="py-16">
      <h1 className="text-4xl font-bold">{notice.title}</h1>
      <PrivacyNotice
        forms={allForms}
        className="mt-6 max-w-3xl space-y-4"
        headingClassName="mt-8 text-2xl font-semibold"
        listClassName="list-disc space-y-1 pl-6"
        linkClassName="underline underline-offset-4"
      />
    </section>
  )
}

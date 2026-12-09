/**
 * STARTER TEST INTERFACE – advanced inquiry form page. Loaded with React.lazy (see
 * ../pages.tsx) to verify route-level code splitting together with prerendering and hydration.
 */
import { useLocale } from '../../core/routing/hooks'
import { ExampleForm } from '../ExampleForm'
import { inquiryForm } from './inquiry-form'

export default function MultipageContact() {
  const locale = useLocale()
  const fi = locale === 'fi'
  return (
    <section className="py-16">
      <h1 className="text-4xl font-bold">{fi ? 'Yhteydenotto' : 'Contact'}</h1>
      <p className="mt-4 mb-8 max-w-2xl text-lg">
        {fi
          ? 'Laajan lomakkeen esimerkki: palvelun valinta ja ehdollinen kenttä (”Muu asia”). Demotilassa mitään ei lähetetä.'
          : 'Advanced form example: service selection and a conditional field ("Something else"). Nothing is sent in demo mode.'}
      </p>
      <ExampleForm spec={inquiryForm(locale)} submitLabel={fi ? 'Lähetä yhteydenotto' : 'Send inquiry'} />
    </section>
  )
}

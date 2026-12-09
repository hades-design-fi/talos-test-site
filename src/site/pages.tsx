/**
 * STARTER TEST INTERFACE – route id → example page component (wired in src/app/pages.ts).
 */
import { lazy, Suspense, type ComponentType } from 'react'
import { Link } from 'react-router'
import { useHomePath, useLocale } from '../core/routing/hooks'
import { site } from '../core/runtime'
import { ExampleLayout } from './ExampleLayout'
import { ExamplePrivacy } from './ExamplePrivacy'
import { HermesHome } from './hermes/HermesHome'
import { MultipageHome, MultipageServiceDetail, MultipageServices } from './multipage/pages'

// Route-level code splitting: the form code loads only with the contact page. Prerendering waits
// for the lazy chunk (prerenderToNodeStream) and hydration keeps the server HTML until it loads.
const LazyContact = lazy(() => import('./multipage/Contact'))
function MultipageContact() {
  return (
    <Suspense fallback={null}>
      <LazyContact />
    </Suspense>
  )
}

export function ExampleNotFound() {
  const home = useHomePath()
  const fi = useLocale() === 'fi'
  return (
    <section className="py-16">
      <h1 className="text-4xl font-bold">{fi ? 'Sivua ei löytynyt' : 'Page not found'}</h1>
      <p className="mt-4 max-w-2xl text-lg">{fi ? 'Hakemaasi sivua ei ole olemassa tai se on siirretty.' : 'The page does not exist or has moved.'}</p>
      <p className="mt-6">
        <Link to={home} className="inline-block rounded bg-neutral-900 px-5 py-3 font-semibold text-white">
          {fi ? 'Etusivulle' : 'Home page'}
        </Link>
      </p>
    </section>
  )
}

export { ExampleLayout }

export const examplePages: Record<string, ComponentType> =
  site.package === 'hermes'
    ? { home: HermesHome, privacy: ExamplePrivacy }
    : {
        home: MultipageHome,
        services: MultipageServices,
        'service-detail': MultipageServiceDetail,
        contact: MultipageContact,
        'home-en': MultipageHome,
        'services-en': MultipageServices,
        'service-detail-en': MultipageServiceDetail,
        'contact-en': MultipageContact,
        privacy: ExamplePrivacy,
        'privacy-en': ExamplePrivacy,
      }

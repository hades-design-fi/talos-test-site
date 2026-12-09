import { Route, Routes } from 'react-router'
import { SiteShell } from '../core/SiteShell'
import { pageRoutes } from '../core/routing/routes'
import { routes } from '../routes'
import { Layout, NotFoundPage, pages } from './pages'

/** Every route of the registry → its page component, inside the project layout. */
export function App() {
  return (
    <SiteShell>
      <Routes>
        <Route element={<Layout />}>
          {pageRoutes(routes).map((route) => {
            const Page = pages[route.id]
            if (!Page) throw new Error(`No page component for route "${route.id}" in src/app/pages.ts`)
            return <Route key={route.id} path={route.path} element={<Page />} caseSensitive />
          })}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </SiteShell>
  )
}

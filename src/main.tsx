import { startTransition, StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './app/App'
import './styles/index.css'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'
const container = document.getElementById('root')!
const app = (
  <StrictMode>
    <BrowserRouter basename={basename}>
      <App />
    </BrowserRouter>
  </StrictMode>
)

// Prerendered pages hydrate; the dev server renders from scratch. Hydrating inside a transition
// lets React split the work into short slices instead of one long task (the page is already
// visible and usable from the prerendered HTML; early clicks are replayed after hydration).
if (container.firstElementChild) startTransition(() => void hydrateRoot(container, app))
else createRoot(container).render(app)

import type { ComponentProps, MouseEvent } from 'react'
import { useStrings } from '../routing/hooks'
import { MAIN_ID } from '../routing/RouteAnnouncer'

/** The page's single <main> landmark – focus target of the skip link and of route changes. */
export function Main(props: Omit<ComponentProps<'main'>, 'id' | 'tabIndex'>) {
  return <main id={MAIN_ID} tabIndex={-1} {...props} />
}

/** First focusable element of every page. Visible on focus (base styles: .skip-link). */
export function SkipLink({ className = 'skip-link', children }: { className?: string; children?: string }) {
  const t = useStrings()
  return (
    <a href={`#${MAIN_ID}`} className={className} onClick={skipToMain}>
      {children ?? t('skipLink')}
    </a>
  )
}

/** Handles the jump in JS: a native #fragment would be treated as a router navigation. */
function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
  const main = document.getElementById(MAIN_ID)
  if (!main) return
  event.preventDefault()
  main.focus({ preventScroll: true })
  main.scrollIntoView({ block: 'start', behavior: 'instant' })
}

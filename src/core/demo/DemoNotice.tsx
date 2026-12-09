import type { ReactNode } from 'react'
import { isDemo } from '../runtime'

/**
 * Concept demo notice – FOOTER ONLY (Master Prompt §16, mandatory).
 *
 * Renders "Konseptidemo" (plus optional clarification) in demo builds and nothing at all in
 * production builds. Place it in the footer and nowhere else: never above the header, in the
 * navigation, in the hero, or as a floating/sticky banner or overlay. Style it discreetly but
 * readably as part of the footer design. data-demo-notice is the test hook.
 *
 * Functionality-specific notices (e.g. the form's "Demoversio – viestiä ei lähetetty.") are
 * separate and stay where the functionality is.
 */
export function DemoNotice({ className, children }: { className?: string; children?: ReactNode }) {
  if (!isDemo) return null
  // An inline <span>, so it is valid inside a footer <p> as well as in a <div> (a <p> inside a <p>
  // breaks hydration on every page). Add `block` to the class name when it needs its own line.
  return (
    <span className={className} data-demo-notice="">
      <strong>Konseptidemo</strong>
      {children ? <> {children}</> : null}
    </span>
  )
}

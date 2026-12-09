import { useState, type ReactNode } from 'react'
import { track, type AnalyticsEvent } from '../analytics'

/**
 * Privacy-conscious third-party embed (Google Maps, video …): nothing is requested from the third
 * party until the visitor asks for it, and no API key is needed for a Maps embed URL.
 * Unstyled – pass the placeholder design as children and style the wrapper yourself.
 *
 *   <ClickToLoadEmbed title="Kartta: …" src={mapsEmbedUrl} buttonLabel="Näytä kartta">
 *     <p>Kartta ladataan Google Mapsista vasta, kun avaat sen.</p>
 *   </ClickToLoadEmbed>
 *
 * Always also offer a plain link (e.g. "Avaa Google Mapsissa" via ExternalLink).
 */
export function ClickToLoadEmbed({
  title,
  src,
  buttonLabel,
  children,
  className,
  frameClassName,
  buttonClassName,
  event = 'map_load',
}: {
  title: string
  src: string
  buttonLabel: string
  children?: ReactNode
  className?: string
  frameClassName?: string
  buttonClassName?: string
  event?: AnalyticsEvent
}) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={className} data-embed={loaded ? 'loaded' : 'idle'}>
      {loaded ? (
        <iframe title={title} src={src} className={frameClassName} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      ) : (
        <>
          {children}
          <button
            type="button"
            className={buttonClassName}
            onClick={() => {
              setLoaded(true)
              track(event)
            }}
          >
            {buttonLabel}
          </button>
        </>
      )}
    </div>
  )
}

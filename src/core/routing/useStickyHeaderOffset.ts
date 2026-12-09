import { useEffect, useLayoutEffect, type RefObject } from 'react'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/**
 * Keeps the CSS variable --header-offset equal to the sticky header's height. The base styles use
 * it as scroll-padding-top, so anchor links and #fragment URLs never hide a section heading
 * under the header. Also set a CSS default for --header-offset that matches the header design, so
 * the very first fragment jump (before JavaScript) is correct too.
 */
export function useStickyHeaderOffset(ref: RefObject<HTMLElement | null>) {
  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const root = document.documentElement
    const update = () => root.style.setProperty('--header-offset', `${Math.ceil(el.getBoundingClientRect().height)}px`)
    update()
    if (!('ResizeObserver' in window)) return
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--header-offset')
    }
  }, [ref])
}

import { useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'

/**
 * Open/close state for a mobile menu or other disclosure panel:
 * closes on every navigation and on Escape (focus returns to the toggle button).
 * Spread buttonProps on the toggle <button> and panelProps on the panel; style freely.
 * data-menu-button is the test hook of the generic Playwright suite.
 */
export function useDisclosure() {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const { key } = useLocation()

  // Close on navigation (state adjusted during render – no extra effect pass).
  const [lastKey, setLastKey] = useState(key)
  if (lastKey !== key) {
    setLastKey(key)
    if (open) setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return {
    open,
    setOpen,
    close: () => setOpen(false),
    buttonProps: {
      ref: buttonRef,
      type: 'button' as const,
      'aria-expanded': open,
      'aria-controls': panelId,
      onClick: () => setOpen((o) => !o),
      'data-menu-button': '',
    },
    panelProps: { id: panelId, hidden: !open },
  }
}

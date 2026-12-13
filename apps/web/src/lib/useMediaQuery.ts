import { useSyncExternalStore } from 'react'

/** Tailwind's `lg` breakpoint, where admin pages switch to their wide-screen layout. */
export const WIDE = '(min-width: 64rem)'

/**
 * Whether a media query matches, kept up to date as the window resizes. For layouts that
 * change what's on the page, not just how it looks (CSS breakpoints do that).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

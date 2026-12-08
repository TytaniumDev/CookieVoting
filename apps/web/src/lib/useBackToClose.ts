import { useEffect, useId, useRef } from 'react'

/** Where an entry's open pop-ups are listed in `history.state`, beside React Router's own keys. */
const KEY = 'closesOnBack'

/** Pop-ups open right now, by id. An entry naming one that isn't is stale. */
const openIds = new Set<string>()

function marks(): readonly string[] {
  const state: unknown = window.history.state
  const list = (state as Record<string, unknown> | null)?.[KEY]
  return Array.isArray(list) ? (list as string[]) : []
}

function withMarks(list: readonly string[]): Record<string, unknown> {
  const state = (window.history.state ?? {}) as Record<string, unknown>
  return { ...state, [KEY]: list.length ? list : undefined }
}

/**
 * Lets the browser's Back (the phone's button or the iPhone's swipe from the edge) close a
 * pop-up instead of leaving the page under it. Opening adds a history entry for the same
 * address, Back takes it off and calls `onClose`, and closing it any other way (✕, Escape,
 * the backdrop, a drag, Save) takes the entry off again, so Back then works as before.
 *
 * Uses the History API directly rather than React Router, so pop-ups work outside a router
 * (stories); the router sees a same-address entry and ignores it. See also
 * `dropStaleBackEntries`.
 */
export function useBackToClose(open: boolean, onClose: () => void) {
  const id = useId()
  // Callers pass a fresh function each render; don't re-add the entry for it.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    if (!open) return
    openIds.add(id)
    if (!marks().includes(id)) window.history.pushState(withMarks([...marks(), id]), '')
    const onPop = () => {
      if (!marks().includes(id)) close.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      openIds.delete(id)
      window.removeEventListener('popstate', onPop)
      // Closed some other way while its entry is still the current one: take it off.
      // (After a moment: React's strict mode closes and reopens on mount, which isn't a close.)
      queueMicrotask(() => {
        if (!openIds.has(id) && marks().at(-1) === id) window.history.back()
      })
    }
  }, [open, id])
}

/**
 * Entries left over from pop-ups that are no longer open: after a reload with one open,
 * or Forward back onto a pop-up's entry once it's closed. Each would make Back look like
 * it did nothing. Call once at start-up: it steps back off them. (A pop-up's entry always
 * sits on its page's own entry, so this never leaves the site.)
 */
export function dropStaleBackEntries() {
  const dropStale = () => {
    if (marks().some((m) => !openIds.has(m))) window.history.back()
  }
  dropStale()
  window.addEventListener('popstate', dropStale)
}

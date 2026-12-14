import { useCallback, useEffect, useState } from 'react'
import { usePageVisible } from './usePageVisible.ts'

/** How long a save or a load runs before the page offers a retry. */
export const TAKING_LONG_MS = 10_000

/**
 * Whether `busy` has been true for `ms` without a break, so the page can say so and offer
 * a retry instead of spinning forever. `restart` starts the wait again (after a retry).
 *
 * Only time on screen counts. A phone pauses a page in the background, so a voter who
 * locks the phone mid-load comes back to a page that was paused, not stuck; their timer
 * starts again from zero rather than saying "Still loading" the moment they return
 * (COOKIE-VOTING-H).
 */
export function useTakingLong(busy: boolean, ms = TAKING_LONG_MS): [boolean, () => void] {
  const visible = usePageVisible()
  const counting = busy && visible
  // Each stretch of counting, and each restart, is a new attempt with its own timer.
  const [attempt, setAttempt] = useState(0)
  const [lateAttempt, setLateAttempt] = useState<number | null>(null)
  const [wasCounting, setWasCounting] = useState(counting)
  if (counting !== wasCounting) {
    setWasCounting(counting)
    if (counting) setAttempt((a) => a + 1)
  }

  useEffect(() => {
    if (!counting) return
    const timer = setTimeout(() => setLateAttempt(attempt), ms)
    return () => clearTimeout(timer)
  }, [counting, attempt, ms])

  const restart = useCallback(() => setAttempt((a) => a + 1), [])
  return [counting && lateAttempt === attempt, restart]
}

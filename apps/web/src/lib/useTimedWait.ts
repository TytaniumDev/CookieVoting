import { useEffect } from 'react'
import { startWait } from './monitoring.ts'

/**
 * While `busy`, times the wait in Sentry as `action` (see `startWait`). Each stretch of
 * being busy is one wait; unmounting ends it too.
 */
export function useTimedWait(busy: boolean, action: string) {
  useEffect(() => {
    if (!busy) return
    return startWait(action)
  }, [busy, action])
}

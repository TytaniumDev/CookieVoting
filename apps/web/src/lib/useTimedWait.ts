import { useEffect } from 'react'
import { startWait } from './monitoring.ts'
import { usePageVisible } from './usePageVisible.ts'

/**
 * While `busy`, times the wait in Sentry as `action` (see `startWait`). Each stretch of
 * being busy is one wait; unmounting ends it too. Only time on screen counts: going to the
 * background ends the stretch, and coming back starts a new one, so a phone left locked
 * mid-load isn't counted as a voter staring at the spinner.
 */
export function useTimedWait(busy: boolean, action: string) {
  const visible = usePageVisible()
  useEffect(() => {
    if (!busy || !visible) return
    return startWait(action)
  }, [busy, visible, action])
}

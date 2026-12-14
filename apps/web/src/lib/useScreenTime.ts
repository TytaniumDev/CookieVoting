import { useEffect, useRef } from 'react'
import { usePageVisible } from './usePageVisible.ts'

/**
 * Reports time on screen for whichever `screen` is showing (a ballot category, the
 * review): `onTime(screen, 0)` as soon as it shows, so it counts as seen even if the tab is
 * then closed, then the milliseconds it was on screen each time a stretch ends (another
 * screen, the page going to the background, or unmounting). Time in the background isn't
 * counted: a phone left locked mid-ballot isn't a voter thinking.
 */
export function useScreenTime(screen: string, onTime: (screen: string, ms: number) => void) {
  const visible = usePageVisible()
  const report = useRef(onTime)
  useEffect(() => {
    report.current = onTime
  })

  useEffect(() => {
    report.current(screen, 0)
  }, [screen])

  useEffect(() => {
    if (!visible) return
    const since = Date.now()
    return () => report.current(screen, Date.now() - since)
  }, [screen, visible])
}

import type { Subscribe } from './useSubscription.ts'

/**
 * Restarts a listener that Firestore's rules turned down, a few times, before passing the
 * error on. Right after a new anonymous sign-in, Firestore can send a read before it has
 * the new account's token, so a voter's own ballot reads as "permission denied" once
 * (Sentry COOKIE-VOTING-E, 2026-12-13: an iPhone 3 s after signing up), and the page then
 * waited for a ballot that never came. Other errors pass straight through.
 */
export function retryDenied<T>(subscribe: Subscribe<T>, retries = 3, delayMs = 1000): Subscribe<T> {
  return (onData, onError) => {
    let left = retries
    let stop = () => {}
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = () => {
      stop = subscribe(onData, (error) => {
        if (left > 0 && (error as { code?: unknown }).code === 'permission-denied') {
          left -= 1
          timer = setTimeout(start, delayMs)
        } else {
          onError(error)
        }
      })
    }
    start()
    return () => {
      clearTimeout(timer)
      stop()
    }
  }
}

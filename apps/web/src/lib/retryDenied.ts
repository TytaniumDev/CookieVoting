import type { Subscribe } from './useSubscription.ts'

/**
 * Restarts a listener that Firestore turned down, a few times, before passing the error on.
 * A denial can be passing:
 *
 * - Right after a new anonymous sign-in, Firestore can send a read before it has the new
 *   account's token, so a voter's own ballot reads as "permission denied" once (Sentry
 *   COOKIE-VOTING-E, 2026-12-13: an iPhone 3 s after signing up), and the page then waited
 *   for a ballot that never came.
 * - When App Check has no token, even public reads are denied (COOKIE-VOTING-J/K/M,
 *   2026-12-14). Pass `beforeRetry` to get a new one before each retry (`renewAppCheck`).
 *
 * Other errors pass straight through.
 */
export function retryDenied<T>(
  subscribe: Subscribe<T>,
  retries = 3,
  delayMs = 1000,
  beforeRetry: () => Promise<void> = () => Promise.resolve(),
): Subscribe<T> {
  return (onData, onError) => {
    let left = retries
    let stopped = false
    let stop = () => {}
    let timer: ReturnType<typeof setTimeout> | undefined
    const start = () => {
      stop = subscribe(onData, (error) => {
        if (left > 0 && (error as { code?: unknown }).code === 'permission-denied') {
          left -= 1
          timer = setTimeout(() => {
            void beforeRetry().then(() => {
              if (!stopped) start()
            })
          }, delayMs)
        } else {
          onError(error)
        }
      })
    }
    start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stop()
    }
  }
}

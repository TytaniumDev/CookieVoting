import { useEffect, useState } from 'react'
import { reportLoadFailed } from './monitoring.ts'

export type Subscription<T> =
  { status: 'loading' } | { status: 'ready'; data: T } | { status: 'error'; error: Error }

/** Starts a listener and returns the function that stops it (e.g. Firestore's `onSnapshot`). */
export type Subscribe<T> = (
  onData: (data: T) => void,
  onError: (error: Error) => void,
) => () => void

const loading = { status: 'loading' } as const

/**
 * Keeps a realtime listener open while the component is mounted and returns its latest
 * value. The listener restarts when `key` changes and always stops on unmount, so pages
 * never leak Firestore reads (PRD §14). Pass `null` to subscribe to nothing.
 *
 * A listener that fails is reported to Sentry by what it reads (the key's first part, so
 * no ids or emails), since its page then shows an error instead of the data.
 */
export function useSubscription<T>(subscribe: Subscribe<T> | null, key: string): Subscription<T> {
  const [state, setState] = useState<{ key: string; value: Subscription<T> }>({
    key,
    value: loading,
  })

  useEffect(() => {
    if (!subscribe) return
    return subscribe(
      (data) => setState({ key, value: { status: 'ready', data } }),
      (error) => {
        reportLoadFailed(error, key.split('/')[0] ?? key)
        setState({ key, value: { status: 'error', error } })
      },
    )
    // `key` identifies the subscription; `subscribe` is usually a fresh closure each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Until the new listener reports, don't show the previous key's data.
  return subscribe && state.key === key ? state.value : loading
}

import { paths, PRESENCE_HEARTBEAT_MS } from '@cookie-voting/shared'
import type { Functions } from 'firebase/functions'
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { useEffect } from 'react'
import { app, db, emulatorHost, usingEmulators } from './firebase.ts'

let functions: Promise<Functions> | null = null

/** The Functions SDK, loaded on first use so it stays out of the voter's first download. */
function loadFunctions(): Promise<Functions> {
  functions ??= import('firebase/functions').then(({ connectFunctionsEmulator, getFunctions }) => {
    const instance = getFunctions(app, 'us-west1')
    if (usingEmulators) connectFunctionsEmulator(instance, emulatorHost, 5001)
    return instance
  })
  return functions
}

/**
 * Asks the server to drop a pin on the admin war room's map for this voter's ballot
 * (`recordVoteLocation`). Fire and forget: a pin that fails just isn't on the map, and the
 * ballot counts all the same.
 */
export async function recordVoteLocation(eventId: string): Promise<void> {
  try {
    const { httpsCallable } = await import('firebase/functions')
    await httpsCallable(await loadFunctions(), 'recordVoteLocation')({ eventId })
  } catch {
    // Offline, or the function isn't deployed: the map misses this one.
  }
}

/**
 * Counts this page as open in the war room's "voting now" while it's visible: refreshes
 * `events/{id}/presence/{uid}` every minute, and deletes it when the page is hidden or
 * left. Pass `null` until the voter is signed in. Failures are ignored; it's just a count.
 */
export function usePresenceHeartbeat(eventId: string, uid: string | null): void {
  useEffect(() => {
    if (uid === null) return
    const ref = doc(db, paths.presenceOf(eventId, uid))
    let timer: ReturnType<typeof setInterval> | undefined
    const beat = () => void setDoc(ref, { lastSeen: serverTimestamp() }).catch(() => {})
    const leave = () => {
      clearInterval(timer)
      timer = undefined
      void deleteDoc(ref).catch(() => {})
    }
    const update = () => {
      if (document.visibilityState !== 'visible') return leave()
      if (timer !== undefined) return
      beat()
      timer = setInterval(beat, PRESENCE_HEARTBEAT_MS)
    }
    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pagehide', leave)
    return () => {
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('pagehide', leave)
      leave()
    }
  }, [eventId, uid])
}

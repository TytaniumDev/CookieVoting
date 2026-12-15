import { paths, PRESENCE_HEARTBEAT_MS } from '@cookie-voting/shared'
import type { Functions } from 'firebase/functions'
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { useEffect } from 'react'
import { app, db, emulatorHost, usingEmulators } from './firebase.ts'

let functions: Promise<Functions> | null = null

/** The Functions SDK, loaded on first use so it stays out of the voter's first download. */
export function loadFunctions(): Promise<Functions> {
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

const visitKey = (eventId: string) => `warRoomVisit/${eventId}`
/** Joins in flight, by event, so a page that asks twice at once makes one visit. */
const joining = new Map<string, Promise<string | null>>()

function storedVisit(eventId: string): string | null {
  try {
    return sessionStorage.getItem(visitKey(eventId))
  } catch {
    return null
  }
}

function storeVisit(eventId: string, viewerId: string | null): void {
  try {
    if (viewerId === null) sessionStorage.removeItem(visitKey(eventId))
    else sessionStorage.setItem(visitKey(eventId), viewerId)
  } catch {
    // Private mode without storage: a reload just makes a new visit.
  }
}

/**
 * Makes a new war room visit for this tab (`joinWarRoom`, which looks up roughly where it
 * is) and remembers its id for the tab's lifetime. Null if that fails.
 */
function joinWarRoom(eventId: string): Promise<string | null> {
  let pending = joining.get(eventId)
  if (!pending) {
    pending = (async () => {
      const { httpsCallable } = await import('firebase/functions')
      const join = httpsCallable<{ eventId: string }, { viewerId: string }>(
        await loadFunctions(),
        'joinWarRoom',
      )
      return (await join({ eventId })).data.viewerId
    })()
      .then((viewerId) => {
        storeVisit(eventId, viewerId)
        return viewerId
      })
      .catch(() => null)
      .finally(() => joining.delete(eventId))
    joining.set(eventId, pending)
  }
  return pending
}

/**
 * Shows this page in the admins' war room ("Voting now", and a "here now" dot where it
 * roughly is) while it's visible (owner, 2026-12-13). The tab's first visit asks the server
 * to make one under a random id (not the voter's uid, so it can't be tied to their ballot);
 * after that the page refreshes its `lastSeen` every minute, and a reload keeps the same
 * visit. Hidden pages stop, and the war room drops them a couple of minutes later. Pass
 * `signedIn` once the voter is signed in. Failures are ignored; it's just for fun.
 */
export function useWarRoomVisit(eventId: string, signedIn: boolean): void {
  useEffect(() => {
    if (!signedIn) return
    let timer: ReturnType<typeof setInterval> | undefined
    const beat = async () => {
      const viewerId = storedVisit(eventId)
      if (viewerId === null) {
        await joinWarRoom(eventId)
        return
      }
      try {
        await updateDoc(doc(db, paths.viewer(eventId, viewerId)), { lastSeen: serverTimestamp() })
      } catch (e) {
        // The visit is gone (another event's data was cleared, say): start a new one.
        if ((e as { code?: string }).code !== 'not-found') return
        storeVisit(eventId, null)
        await joinWarRoom(eventId)
      }
    }
    const stop = () => {
      clearInterval(timer)
      timer = undefined
    }
    const update = () => {
      if (document.visibilityState !== 'visible') return stop()
      if (timer !== undefined) return
      void beat()
      timer = setInterval(() => void beat(), PRESENCE_HEARTBEAT_MS)
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => {
      document.removeEventListener('visibilitychange', update)
      stop()
    }
  }, [eventId, signedIn])
}

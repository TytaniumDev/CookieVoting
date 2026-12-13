import type { CategoryPlaces } from '@cookie-voting/shared'

/**
 * A voter's picks before they submit, kept on the device so a reload (a phone dropping
 * the tab, pull-to-refresh, a deploy's stale-chunk reload) doesn't lose them. One per
 * event and voter, cleared once the ballot is sent.
 */
export interface BallotDraft {
  /** Medals given so far, by category id. */
  medals: Readonly<Record<string, CategoryPlaces>>
  /** Where the voter was: a category id, `REVIEW`, or null for the first category. */
  at: string | null
}

/** `BallotDraft.at` for the review screen. Never a category id: ids can't contain '/'. */
export const REVIEW = '/review'

const keyFor = (eventId: string, uid: string) => `cookie-voting:ballot-draft:${eventId}:${uid}`

/** The saved draft, or null if there's none or it can't be read. */
export function loadBallotDraft(eventId: string, uid: string): BallotDraft | null {
  try {
    const raw = safeLocalStorage()?.getItem(keyFor(eventId, uid))
    if (!raw) return null
    const draft: unknown = JSON.parse(raw)
    return isBallotDraft(draft) ? draft : null
  } catch {
    return null
  }
}

/** Saves the draft. Best effort: without storage (private mode, full) picks stay in memory. */
export function saveBallotDraft(eventId: string, uid: string, draft: BallotDraft): void {
  try {
    safeLocalStorage()?.setItem(keyFor(eventId, uid), JSON.stringify(draft))
  } catch {
    // Storage full or blocked: nothing to do.
  }
}

export function clearBallotDraft(eventId: string, uid: string): void {
  try {
    safeLocalStorage()?.removeItem(keyFor(eventId, uid))
  } catch {
    // Storage blocked: nothing was saved either.
  }
}

function isBallotDraft(value: unknown): value is BallotDraft {
  if (typeof value !== 'object' || value === null) return false
  const { medals, at } = value as Record<string, unknown>
  if (at !== null && typeof at !== 'string') return false
  if (typeof medals !== 'object' || medals === null || Array.isArray(medals)) return false
  return Object.values(medals).every(
    (places) =>
      Array.isArray(places) && places.every((id) => id === null || typeof id === 'string'),
  )
}

function safeLocalStorage(): Storage | undefined {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

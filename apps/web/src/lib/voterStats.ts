import { paths, type VoterStatsDoc } from '@cookie-voting/shared'
import {
  collection,
  doc,
  FieldPath,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  type FieldValue,
} from 'firebase/firestore'
import { currentDevice } from './device.ts'
import { db } from './firebase.ts'

/**
 * How each voter gets through the ballot, for the admins' Voting stats page (owner,
 * 2026-12-14): one `voterStats` document per voter and browser, under a random id kept on
 * the device (not the voter's uid, so it can't be tied to a ballot). Everything here is
 * fire and forget: a write that fails just leaves a gap in the stats, and never shows the
 * voter anything or holds up their ballot.
 */

const keyFor = (eventId: string, uid: string) => `cookie-voting:voter-stats:${eventId}:${uid}`

function storedId(eventId: string, uid: string): string | null {
  try {
    return window.localStorage.getItem(keyFor(eventId, uid))
  } catch {
    return null
  }
}

function storeId(eventId: string, uid: string, statsId: string | null): void {
  try {
    if (statsId === null) window.localStorage.removeItem(keyFor(eventId, uid))
    else window.localStorage.setItem(keyFor(eventId, uid), statsId)
  } catch {
    // Storage blocked: each page load makes a new record, which counts as a new voter.
  }
}

/** Makes this voter's record, with any first values, and remembers its id. */
function create(eventId: string, uid: string, values: Partial<VoterStatsDoc<FieldValue>>) {
  const ref = doc(collection(db, paths.voterStats(eventId)))
  storeId(eventId, uid, ref.id)
  const record: VoterStatsDoc<FieldValue> = {
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    device: currentDevice(),
    visits: 0,
    screenMs: {},
    reviewEdits: 0,
    sendFailures: 0,
    changesAfterSending: 0,
    ...values,
  }
  setDoc(ref, record).catch(() => {
    // Not saved (voting closed first, or offline for good): the stats miss this voter.
  })
}

/**
 * Changes this voter's record, if it has one. Takes field paths and values in pairs, as
 * `updateDoc` does.
 */
function update(eventId: string, uid: string, ...fieldsAndValues: unknown[]): boolean {
  const statsId = storedId(eventId, uid)
  if (statsId === null) return false
  const [field, value, ...more] = fieldsAndValues
  updateDoc(
    doc(db, paths.voterStat(eventId, statsId)),
    field as FieldPath,
    value,
    ...more,
    'updatedAt',
    serverTimestamp(),
  ).catch((e: unknown) => {
    // The record is gone (its event's data was cleared): start a new one next time.
    if ((e as { code?: string }).code === 'not-found') storeId(eventId, uid, null)
  })
  return true
}

/**
 * Milliseconds from opening the link to now, if this page load started on the current
 * page (not on another page of the app, whose time would count too).
 */
function msSinceLanding(): number | undefined {
  const [navigation] = performance.getEntriesByType?.('navigation') ?? []
  if (!navigation) return undefined
  try {
    if (new URL(navigation.name).pathname !== window.location.pathname) return undefined
  } catch {
    return undefined
  }
  return Math.round(performance.now())
}

/** Ballots already counted as opened in this page load, so a remount doesn't count twice. */
const opened = new Set<string>()

/**
 * The ballot is on screen: counts a visit (each page load that shows it once), and on the
 * first visit makes the record, with this browser's device and how long the page took.
 */
export function recordBallotOpened(eventId: string, uid: string): void {
  const key = `${eventId}:${uid}`
  if (opened.has(key)) return
  opened.add(key)
  if (update(eventId, uid, 'visits', increment(1))) return
  const loadMs = msSinceLanding()
  create(eventId, uid, { visits: 1, ...(loadMs !== undefined && { loadMs }) })
}

/** Adds time on screen to a ballot screen (a category id or `REVIEW_SCREEN`). */
export function recordScreenTime(eventId: string, uid: string, screen: string, ms: number): void {
  update(eventId, uid, new FieldPath('screenMs', screen), increment(Math.round(ms)))
}

/** The voter went back to a category from the review. */
export function recordReviewEdit(eventId: string, uid: string): void {
  update(eventId, uid, 'reviewEdits', increment(1))
}

/** Sending the ballot failed. */
export function recordSendFailure(eventId: string, uid: string): void {
  update(eventId, uid, 'sendFailures', increment(1))
}

/** The server has the ballot. */
export function recordSent(
  eventId: string,
  uid: string,
  sent: { sendMs: number; bonusSkipped: number; choseOwn: boolean },
): void {
  update(
    eventId,
    uid,
    'sentAt',
    serverTimestamp(),
    'sendMs',
    Math.round(sent.sendMs),
    'bonusSkipped',
    sent.bonusSkipped,
    'choseOwn',
    sent.choseOwn,
  )
}

/** The voter chose the results instead of voting. */
export function recordChoseResults(eventId: string, uid: string): void {
  if (!update(eventId, uid, 'choseResults', true)) create(eventId, uid, { choseResults: true })
}

/**
 * The voter changed a category from the waiting room. Only counted for voters with a
 * record (those who voted before the stats began have none).
 */
export function recordChangeAfterSending(eventId: string, uid: string): void {
  update(eventId, uid, 'changesAfterSending', increment(1))
}

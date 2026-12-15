import { paths } from '@cookie-voting/shared'
import type { Firestore } from 'firebase-admin/firestore'

/** True for a verified Google account whose lowercase email is listed in `admins/`. */
export async function isAdminCaller(
  db: Firestore,
  email: string | undefined,
  emailVerified: boolean | undefined,
): Promise<boolean> {
  if (!email || emailVerified !== true) return false
  return (await db.doc(paths.admin(email.toLowerCase())).get()).exists
}

/**
 * Deletes an event and everything under it (categories, plates, setup, ballots, results,
 * votePins, viewers, voterStats). The event document goes first so that the result
 * triggers fired by the deletions see no event and leave no results behind.
 */
export async function deleteEventData(db: Firestore, eventId: string): Promise<void> {
  const eventRef = db.doc(paths.event(eventId))
  await eventRef.delete()
  await db.recursiveDelete(eventRef)
}

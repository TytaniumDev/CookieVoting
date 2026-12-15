import type { VoteLocation } from '@cookie-voting/shared'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { logger } from 'firebase-functions'
import { onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore'
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https'
import { deleteEventData, isAdminCaller } from './deleteEvent.ts'
import { recomputeResults } from './recomputeResults.ts'
import { addViewer, clientIp, lookupLocation, recordVotePin } from './votePins.ts'

initializeApp()
setGlobalOptions({ region: 'us-west1', maxInstances: 10 })

async function recompute(eventId: string, reason: string): Promise<void> {
  const outcome = await recomputeResults(getFirestore(), eventId)
  logger.info('recomputeResults', { eventId, reason, outcome })
}

/** A voter submitted a ballot or changed a category on it. */
export const onBallotWritten = onDocumentWritten('events/{eventId}/ballots/{uid}', (event) =>
  recompute(event.params.eventId, 'ballot'),
)

/** The roster or baker assignments changed. */
export const onSetupWritten = onDocumentWritten('events/{eventId}/private/setup', (event) =>
  recompute(event.params.eventId, 'setup'),
)

/** Votes were imported from a past year's Google Form. */
export const onImportedVotesWritten = onDocumentWritten(
  'events/{eventId}/private/import',
  (event) => recompute(event.params.eventId, 'import'),
)

/** A category was added, renamed, reordered or deleted. */
export const onCategoryWritten = onDocumentWritten(
  'events/{eventId}/categories/{categoryId}',
  (event) => recompute(event.params.eventId, 'category'),
)

/** A plate photo was added or deleted, or its cookies or their categories changed. */
export const onPlateWritten = onDocumentWritten('events/{eventId}/plates/{plateId}', (event) =>
  recompute(event.params.eventId, 'plate'),
)

/** The event moved between setup, voting and results. */
export const onEventStatusChanged = onDocumentUpdated('events/{eventId}', async (event) => {
  if (event.data?.before.get('status') === event.data?.after.get('status')) return
  await recompute(event.params.eventId, 'status')
})

/**
 * The signed-in caller, the event they name, and roughly where their request came from.
 * The address is used for the lookup (ipwho.is, no key) and never stored; a failed lookup
 * gives a null location.
 */
async function locateCaller(
  request: CallableRequest<unknown>,
): Promise<{ uid: string; eventId: string; location: VoteLocation | null }> {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.')
  const eventId: unknown = (request.data as { eventId?: unknown } | null)?.eventId
  if (typeof eventId !== 'string' || !/^[\w-]{1,128}$/.test(eventId)) {
    throw new HttpsError('invalid-argument', 'eventId is required.')
  }
  const raw = request.rawRequest
  const location = await lookupLocation(clientIp(raw.headers['x-forwarded-for'], raw.ip), {
    onError: (reason) => logger.warn('Location lookup failed', { reason }),
  })
  return { uid, eventId, location }
}

/**
 * A voter's page calls this once their ballot is in: it adds a pin to the admin war room's
 * map. The pin has no voter id (owner, 2026-12-12).
 */
export const recordVoteLocation = onCall(async (request) => {
  const { uid, eventId, location } = await locateCaller(request)
  const outcome = await recordVotePin(getFirestore(), eventId, uid, location)
  logger.info('recordVoteLocation', { eventId, outcome, located: location !== null })
  return { outcome }
})

/**
 * A voter or results page calls this when it opens: it adds a "here now" visitor to the
 * war room under a random id, which it returns for the page to keep fresh (owner,
 * 2026-12-13). The id isn't the voter's uid, so a visit can't be tied to a ballot.
 */
export const joinWarRoom = onCall(async (request) => {
  const { eventId, location } = await locateCaller(request)
  const viewerId = await addViewer(getFirestore(), eventId, location)
  if (viewerId === null) throw new HttpsError('not-found', 'No such event.')
  logger.info('joinWarRoom', { eventId, located: location !== null })
  return { viewerId }
})

/**
 * An admin deletes an event for good: the event, its categories, photos' records, setup,
 * ballots, results and stats. Clients can't delete ballots or results themselves (the
 * rules forbid it), so this does it with the Admin SDK. Photo files are removed by the
 * admin's page before it calls this.
 */
export const deleteEvent = onCall(async (request) => {
  const { token } = request.auth ?? {}
  if (!request.auth) throw new HttpsError('unauthenticated', 'Sign in first.')
  if (!(await isAdminCaller(getFirestore(), token?.email, token?.email_verified))) {
    throw new HttpsError('permission-denied', 'Only admins can delete events.')
  }
  const eventId: unknown = (request.data as { eventId?: unknown } | null)?.eventId
  if (typeof eventId !== 'string' || !/^[\w-]{1,128}$/.test(eventId)) {
    throw new HttpsError('invalid-argument', 'eventId is required.')
  }
  await deleteEventData(getFirestore(), eventId)
  logger.info('deleteEvent', { eventId })
  return { deleted: true }
})

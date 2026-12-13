import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { logger } from 'firebase-functions'
import { onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { recomputeResults } from './recomputeResults.ts'
import { clientIp, lookupLocation, recordVotePin } from './votePins.ts'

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
 * A voter's page calls this once their ballot is in: it looks up roughly where the
 * request came from and adds a pin to the admin war room's map. The address itself is
 * never stored, and the pin has no voter id (owner, 2026-12-12). The lookup (ipwho.is) has
 * no key; if it fails, the pin is recorded with no location.
 */
export const recordVoteLocation = onCall(async (request) => {
  const uid = request.auth?.uid
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in first.')
  const eventId: unknown = (request.data as { eventId?: unknown } | null)?.eventId
  if (typeof eventId !== 'string' || !/^[\w-]{1,128}$/.test(eventId)) {
    throw new HttpsError('invalid-argument', 'eventId is required.')
  }
  const raw = request.rawRequest
  const location = await lookupLocation(clientIp(raw.headers['x-forwarded-for'], raw.ip), {
    onError: (reason) => logger.warn('Vote location lookup failed', { reason }),
  })
  const outcome = await recordVotePin(getFirestore(), eventId, uid, location)
  logger.info('recordVoteLocation', { eventId, outcome, located: location !== null })
  return { outcome }
})

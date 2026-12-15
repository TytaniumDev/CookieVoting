import {
  eventPlates,
  inDisplayOrder,
  paths,
  PRESENCE_STALE_MS,
  type EventPlate,
  type AdminDoc,
  type AdminRequestDoc,
  type BakerDoc,
  type BallotDoc,
  type CategoryDoc,
  type EventDoc,
  type PlateDoc,
  type ResultsDoc,
  type ViewerDoc,
  type VoterStatsDoc,
  type VotePinDoc,
  type SetupDoc,
  type WhoMadeWhatDoc,
} from '@cookie-voting/shared'
import {
  collection,
  collectionGroup,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
  where,
  type DocumentReference,
  type FirestoreDataConverter,
  type Query,
  type WithFieldValue,
} from 'firebase/firestore'
import { useMemo, useState } from 'react'
import { db, renewAppCheck } from './firebase.ts'
import { retryDenied } from './retryDenied.ts'
import { useSubscription, type Subscribe, type Subscription } from './useSubscription.ts'

/** A document's data plus its id. */
export type WithId<T> = T & { id: string }

/** An admin; `id` is their lowercase email. */
export type Admin = WithId<AdminDoc<Timestamp>>
/** Someone asking to be an admin; `id` is their lowercase email. */
export type AdminRequest = WithId<AdminRequestDoc<Timestamp>>
export type Event = WithId<EventDoc<Timestamp>>
export type Category = WithId<CategoryDoc>
export type Plate = WithId<PlateDoc>
export type Baker = WithId<BakerDoc<Timestamp>>
export type Setup = SetupDoc
export type Ballot = BallotDoc<Timestamp>
export type Results = ResultsDoc<Timestamp>
export type WhoMadeWhat = WhoMadeWhatDoc<Timestamp>
export type VotePin = WithId<VotePinDoc<Timestamp>>
export type Viewer = WithId<ViewerDoc<Timestamp>>
export type VoterStats = WithId<VoterStatsDoc<Timestamp>>

/**
 * Types documents as the shapes in docs/ARCHITECTURE.md. Rules and Cloud Functions keep
 * the data in that shape, so reads are trusted rather than validated field by field.
 */
function converter<T extends object>(): FirestoreDataConverter<WithId<T>, T> {
  return {
    toFirestore: (data) => {
      const { id: _id, ...rest } = data as Record<string, unknown>
      return rest as WithFieldValue<T>
    },
    // Pending server timestamps (e.g. a just-created event's createdAt) read as the
    // local estimate instead of null.
    fromFirestore: (snapshot, options) => ({
      ...(snapshot.data({ ...options, serverTimestamps: 'estimate' }) as T),
      id: snapshot.id,
    }),
  }
}

export const refs = {
  admins: () => collection(db, paths.admins).withConverter(converter<AdminDoc<Timestamp>>()),
  adminRequests: () =>
    collection(db, paths.adminRequests).withConverter(converter<AdminRequestDoc<Timestamp>>()),
  adminRequest: (email: string) =>
    doc(db, paths.adminRequest(email)).withConverter(converter<AdminRequestDoc<Timestamp>>()),
  events: () => collection(db, paths.events).withConverter(converter<EventDoc<Timestamp>>()),
  event: (eventId: string) =>
    doc(db, paths.event(eventId)).withConverter(converter<EventDoc<Timestamp>>()),
  categories: (eventId: string) =>
    collection(db, paths.categories(eventId)).withConverter(converter<CategoryDoc>()),
  plates: (eventId: string) =>
    collection(db, paths.plates(eventId)).withConverter(converter<PlateDoc>()),
  bakers: () => collection(db, paths.bakers).withConverter(converter<BakerDoc<Timestamp>>()),
  setup: (eventId: string) => doc(db, paths.setup(eventId)),
  ballot: (eventId: string, uid: string) => doc(db, paths.ballot(eventId, uid)),
  results: (eventId: string) => doc(db, paths.results(eventId)),
  whoMadeWhat: (eventId: string) => doc(db, paths.whoMadeWhat(eventId)),
  votePins: (eventId: string) =>
    collection(db, paths.votePins(eventId)).withConverter(converter<VotePinDoc<Timestamp>>()),
  viewers: (eventId: string) =>
    collection(db, paths.viewers(eventId)).withConverter(converter<ViewerDoc<Timestamp>>()),
  voterStats: (eventId: string) =>
    collection(db, paths.voterStats(eventId)).withConverter(converter<VoterStatsDoc<Timestamp>>()),
}

/** Listens to one document; `null` when it doesn't exist. */
function watchDoc<T>(ref: DocumentReference<T>): Subscribe<T | null> {
  return (onData, onError) =>
    onSnapshot(ref, (snapshot) => onData(snapshot.exists() ? snapshot.data() : null), onError)
}

/**
 * Like `watchDoc`, but only reports what the server has accepted: while a write is on its
 * way, it keeps reporting the last saved version. So a ballot being sent doesn't count
 * until it's in, and a ballot being changed doesn't vanish (and flash the ballot flow)
 * while the change is on its way.
 */
function watchSavedDoc<T>(ref: DocumentReference<T>): Subscribe<T | null> {
  return (onData, onError) => {
    let saved: T | null = null
    return onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        if (!snapshot.metadata.hasPendingWrites) {
          saved = snapshot.exists() ? snapshot.data() : null
        }
        onData(saved)
      },
      onError,
    )
  }
}

function watchQuery<T>(q: Query<T>): Subscribe<T[]> {
  return (onData, onError) =>
    onSnapshot(q, (snapshot) => onData(snapshot.docs.map((d) => d.data())), onError)
}

/**
 * A listener that Firestore turned down is tried again after getting a new App Check token,
 * since a page with no token is denied even public reads (see `renewAppCheck`).
 */
function retried<T>(subscribe: Subscribe<T>): Subscribe<T> {
  return retryDenied(subscribe, 3, 1000, renewAppCheck)
}

/** All events, newest first (admin dashboard). */
export function useEvents(): Subscription<Event[]> {
  return useSubscription(watchQuery(query(refs.events(), orderBy('createdAt', 'desc'))), 'events')
}

export function useEvent(eventId: string): Subscription<Event | null> {
  return useSubscription(retried(watchDoc(refs.event(eventId))), `event/${eventId}`)
}

/** An event's categories in display order: the normal ones, then the bonus ones. */
export function useCategories(eventId: string): Subscription<Category[]> {
  const categories = useSubscription(
    retried(watchQuery(query(refs.categories(eventId), orderBy('order')))),
    `categories/${eventId}`,
  )
  return useMemo(
    () =>
      categories.status === 'ready'
        ? { status: 'ready', data: inDisplayOrder(categories.data) }
        : categories,
    [categories],
  )
}

/** An event's plate photos in upload order. */
export function usePlates(eventId: string): Subscription<Plate[]> {
  return useSubscription(
    retried(watchQuery(query(refs.plates(eventId), orderBy('order')))),
    `plates/${eventId}`,
  )
}

/**
 * Every plate of an event, live: the plate photos plus, for an event not yet moved to
 * separate plates, its categories' photos (`eventPlates`). Pass the event's categories.
 */
export function useEventPlates(
  eventId: string,
  categories: Subscription<Category[]>,
): Subscription<EventPlate[]> {
  const plates = usePlates(eventId)
  if (plates.status !== 'ready') return plates
  if (categories.status !== 'ready') return categories
  return { status: 'ready', data: eventPlates(plates.data, categories.data) }
}

/** Everyone on the admin list, by email (admin only). */
export function useAdmins(): Subscription<Admin[]> {
  return useSubscription(watchQuery(refs.admins()), 'admins')
}

/** Requests to become an admin, oldest first (admin only). */
export function useAdminRequests(): Subscription<AdminRequest[]> {
  return useSubscription(
    watchQuery(query(refs.adminRequests(), orderBy('requestedAt'))),
    'adminRequests',
  )
}

/** The signed-in Google user's own request to become an admin; pass `null` until known. */
export function useOwnAdminRequest(email: string | null): Subscription<AdminRequest | null> {
  return useSubscription(
    email === null ? null : watchDoc(refs.adminRequest(email)),
    `adminRequest/${email}`,
  )
}

/** The global baker roster, by name (admin only). */
export function useBakers(): Subscription<Baker[]> {
  return useSubscription(watchQuery(query(refs.bakers(), orderBy('name'))), 'bakers')
}

/** The event roster and baker assignments (admin only). */
export function useSetup(eventId: string): Subscription<Setup | null> {
  return useSubscription(
    watchDoc(refs.setup(eventId) as DocumentReference<Setup>),
    `setup/${eventId}`,
  )
}

/**
 * The signed-in voter's ballot once the server has it. Pass `null` until signed in. A
 * ballot still being sent reads as `null`, so "Thanks for voting" never shows for a vote
 * that a reload or a closed tab could still lose. A denied read is tried again, since one
 * can come just after a new anonymous sign-in (see `retryDenied`).
 */
export function useBallot(eventId: string, uid: string | null): Subscription<Ballot | null> {
  return useSubscription(
    uid === null
      ? null
      : retried(watchSavedDoc(refs.ballot(eventId, uid) as DocumentReference<Ballot>)),
    `ballot/${eventId}/${uid}`,
  )
}

/**
 * Live results. Readable by admins always, and by everyone once results are open: pass
 * `null` until then, since a denied read ends the listener.
 */
export function useResults(eventId: string | null): Subscription<Results | null> {
  return useSubscription(
    eventId === null
      ? null
      : retried(watchDoc(refs.results(eventId) as DocumentReference<Results>)),
    `results/${eventId}`,
  )
}

/**
 * Which baker made each cookie, without votes. Readable by anyone who has voted (and by
 * everyone once results open): pass `null` until then, and while it isn't on screen.
 */
export function useWhoMadeWhat(eventId: string | null): Subscription<WhoMadeWhat | null> {
  return useSubscription(
    eventId === null
      ? null
      : retried(watchDoc(refs.whoMadeWhat(eventId) as DocumentReference<WhoMadeWhat>)),
    `whoMadeWhat/${eventId}`,
  )
}

/** War room map pins, oldest first (admin only). */
export function useVotePins(eventId: string): Subscription<VotePin[]> {
  return useSubscription(
    watchQuery(query(refs.votePins(eventId), orderBy('createdAt'))),
    `votePins/${eventId}`,
  )
}

/**
 * War room visits: open voter pages, where each roughly is and when it last checked in
 * (admin only). Only visits seen in the last few minutes, as of when this started
 * listening; the war room drops the rest as they go stale.
 */
export function useViewers(eventId: string): Subscription<Viewer[]> {
  const [since] = useState(() => Timestamp.fromMillis(Date.now() - PRESENCE_STALE_MS))
  return useSubscription(
    watchQuery(query(refs.viewers(eventId), where('lastSeen', '>', since))),
    `viewers/${eventId}`,
  )
}

/**
 * Every voter's stats for the Voting stats page (admin only). Read once rather than
 * listened to: they're for looking back on, and a live page would read every voter's
 * record again each time one moves on a screen.
 */
export function useVoterStats(eventId: string): Subscription<VoterStats[]> {
  return useSubscription<VoterStats[]>((onData, onError) => {
    let active = true
    getDocs(refs.voterStats(eventId))
      .then((snapshot) => {
        if (active) onData(snapshot.docs.map((d) => d.data()))
      })
      .catch((error: Error) => active && onError(error))
    return () => {
      active = false
    }
  }, `voterStats/${eventId}`)
}

/**
 * Every category name ever used, for suggestions (PRD §6.3). Read once rather than
 * listened to: it only feeds autocomplete.
 */
export function usePastCategoryNames(): Subscription<string[]> {
  return useSubscription<string[]>((onData, onError) => {
    let active = true
    getDocs(collectionGroup(db, 'categories'))
      .then((snapshot) => {
        if (active) onData(snapshot.docs.map((d) => String(d.get('name') ?? '')))
      })
      .catch((error: Error) => active && onError(error))
    return () => {
      active = false
    }
  }, 'pastCategoryNames')
}

import {
  mergeCookieEdits,
  paths,
  removeBakerFromSetup,
  removedCookieIds,
  type AdminDoc,
  type AdminRequestDoc,
  type BakerDoc,
  type CategoryDoc,
  type Cookie,
  type EventDoc,
  type EventStatus,
  type PlatePhoto,
  type SetupDoc,
} from '@cookie-voting/shared'
import {
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore'
import { db } from './firebase.ts'
import { deletePlatePhoto } from './storage.ts'

type NewDoc<T> = { [K in keyof T]: T[K] | FieldValue }

/**
 * Puts a Google account (a lowercase email) on the admin list, approving their request
 * if they made one.
 */
export async function addAdmin(email: string, addedBy: string): Promise<void> {
  const admin: NewDoc<AdminDoc<unknown>> = { addedAt: serverTimestamp(), addedBy }
  const batch = writeBatch(db)
  batch.set(doc(db, paths.admin(email)), admin)
  batch.delete(doc(db, paths.adminRequest(email)))
  await batch.commit()
}

/** Asks to become an admin, as the signed-in Google user. */
export async function requestAdminAccess(email: string, name: string | null): Promise<void> {
  const request: NewDoc<AdminRequestDoc<unknown>> = {
    requestedAt: serverTimestamp(),
    ...(name ? { name: name.slice(0, 100) } : {}),
  }
  await setDoc(doc(db, paths.adminRequest(email)), request)
}

/** Declines a request to become an admin; they can ask again. */
export async function declineAdminRequest(email: string): Promise<void> {
  await deleteDoc(doc(db, paths.adminRequest(email)))
}

/** Takes someone off the admin list. Rules stop admins removing themselves. */
export async function removeAdmin(email: string): Promise<void> {
  await deleteDoc(doc(db, paths.admin(email)))
}

/** Creates an event in `setup` with an empty roster; returns its id. */
export async function createEvent(name: string): Promise<string> {
  const eventRef = doc(collection(db, paths.events))
  const event: NewDoc<EventDoc<unknown>> = {
    name: name.trim(),
    status: 'setup',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  const setup: SetupDoc = { bakerIds: [], assignments: {} }
  const batch = writeBatch(db)
  batch.set(eventRef, event)
  batch.set(doc(db, paths.setup(eventRef.id)), setup)
  await batch.commit()
  return eventRef.id
}

/** Renames an event; voters' screens and the results pick up the new name live. */
export async function renameEvent(eventId: string, name: string): Promise<void> {
  await updateDoc(doc(db, paths.event(eventId)), {
    name: name.trim(),
    updatedAt: serverTimestamp(),
  })
}

export async function addBakerToEvent(eventId: string, bakerId: string): Promise<void> {
  await updateDoc(doc(db, paths.setup(eventId)), { bakerIds: arrayUnion(bakerId) })
}

/** Saves a new baker to the global roster and adds them to the event. */
export async function createBakerForEvent(eventId: string, name: string): Promise<string> {
  const bakerRef = doc(collection(db, paths.bakers))
  const baker: NewDoc<BakerDoc<unknown>> = { name: name.trim(), createdAt: serverTimestamp() }
  const batch = writeBatch(db)
  batch.set(bakerRef, baker)
  batch.update(doc(db, paths.setup(eventId)), { bakerIds: arrayUnion(bakerRef.id) })
  await batch.commit()
  return bakerRef.id
}

/** Takes a baker off the event (not the global roster) and unassigns their cookies. */
export async function removeBakerFromEvent(eventId: string, bakerId: string): Promise<void> {
  const setupRef = doc(db, paths.setup(eventId))
  await runTransaction(db, async (tx) => {
    const setup = (await tx.get(setupRef)).data() as SetupDoc | undefined
    if (!setup) return
    tx.set(setupRef, removeBakerFromSetup(setup, bakerId))
  })
}

/** Adds a category at the end of the list, optionally with its plate photo; returns its id. */
export async function addCategory(
  eventId: string,
  name: string,
  order: number,
  photo: PlatePhoto,
): Promise<string> {
  const categoryRef = doc(collection(db, paths.categories(eventId)))
  const category: CategoryDoc = { name: name.trim(), order, photo, cookies: [] }
  const batch = writeBatch(db)
  batch.set(categoryRef, category)
  batch.update(doc(db, paths.event(eventId)), { updatedAt: serverTimestamp() })
  await batch.commit()
  return categoryRef.id
}

export async function renameCategory(
  eventId: string,
  categoryId: string,
  name: string,
): Promise<void> {
  await updateDoc(doc(db, paths.category(eventId, categoryId)), { name: name.trim() })
}

/** Saves a new display order: each category's `order` becomes its index. */
export async function reorderCategories(eventId: string, categoryIds: string[]): Promise<void> {
  const batch = writeBatch(db)
  categoryIds.forEach((id, order) => batch.update(doc(db, paths.category(eventId, id)), { order }))
  await batch.commit()
}

/**
 * Deletes a category, its baker assignments and its plate photo. Allowed even after
 * votes exist (owner decision Q2); those picks simply stop counting.
 */
export async function deleteCategory(
  eventId: string,
  categoryId: string,
  photo: PlatePhoto | null,
): Promise<void> {
  const batch = writeBatch(db)
  batch.delete(doc(db, paths.category(eventId, categoryId)))
  batch.update(doc(db, paths.setup(eventId)), { [`assignments.${categoryId}`]: deleteField() })
  await batch.commit()
  if (photo) await deletePlatePhoto(photo)
}

/**
 * Saves one plate-editor change (`base` → `next`). It's replayed onto the plate as
 * stored now, so another device's edits made meanwhile survive. Cookies the change
 * removed also lose their baker assignment.
 */
export async function saveCookies(
  eventId: string,
  categoryId: string,
  base: readonly Cookie[],
  next: readonly Cookie[],
): Promise<void> {
  const categoryRef = doc(db, paths.category(eventId, categoryId))
  const removedIds = removedCookieIds(base, next)
  await runTransaction(db, async (tx) => {
    const category = (await tx.get(categoryRef)).data() as CategoryDoc | undefined
    if (!category) return
    tx.update(categoryRef, { cookies: mergeCookieEdits(base, next, category.cookies) })
    if (removedIds.length > 0) {
      tx.update(
        doc(db, paths.setup(eventId)),
        Object.fromEntries(
          removedIds.map((id) => [`assignments.${categoryId}.${id}`, deleteField()]),
        ),
      )
    }
  })
}

/** Assigns a cookie to a baker on the event's roster. */
export async function assignBaker(
  eventId: string,
  categoryId: string,
  cookieId: string,
  bakerId: string,
): Promise<void> {
  await updateDoc(doc(db, paths.setup(eventId)), {
    [`assignments.${categoryId}.${cookieId}`]: bakerId,
  })
}

/**
 * Moves the event to another status (owner decision Q2: any order; the rules only keep
 * results open once voting is closed, see `canChangeStatus`). Cloud Functions
 * recompute the results, and voters' screens follow the status live.
 */
export async function setEventStatus(eventId: string, status: EventStatus): Promise<void> {
  await updateDoc(doc(db, paths.event(eventId)), { status, updatedAt: serverTimestamp() })
}

import {
  isLegacyEvent,
  labelNewCookies,
  legacyMigration,
  mergeCookieEdits,
  newBonusDetails,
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
  type PlateDoc,
  type PlatePhoto,
  type SetupDoc,
} from '@cookie-voting/shared'
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type FieldValue,
} from 'firebase/firestore'
import type { Plate } from './data.ts'
import { db } from './firebase.ts'
import { deletePlatePhoto } from './storage.ts'
import { loadFunctions } from './warRoom.ts'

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
  const setup: SetupDoc = { bakerIds: [], cookieBakers: {} }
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

/**
 * Deletes an event for good: first its photo files, then (through the `deleteEvent`
 * function, since the rules keep ballots and results out of clients' reach) everything
 * stored under it. Bakers stay on the global roster.
 */
export async function deleteEvent(eventId: string): Promise<void> {
  const plates = await getDocs(collection(db, paths.plates(eventId)))
  await Promise.all(plates.docs.map((d) => deletePlatePhoto((d.data() as PlateDoc).photo)))
  const [{ httpsCallable }, functions] = await Promise.all([
    import('firebase/functions'),
    loadFunctions(),
  ])
  await httpsCallable(functions, 'deleteEvent')({ eventId })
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

/** Adds a category (just a name) at the end of the list; returns its id. */
export async function addCategory(eventId: string, name: string, order: number): Promise<string> {
  const categoryRef = doc(collection(db, paths.categories(eventId)))
  const category: CategoryDoc = { name: name.trim(), order }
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
 * Adds a bonus category with no cookies yet, after the other bonus categories; returns
 * its id. Its points stay out of the bakers' totals until `setBonusInTotal` says otherwise.
 */
export async function addBonusCategory(
  eventId: string,
  name: string,
  order: number,
): Promise<string> {
  const categoryRef = doc(collection(db, paths.categories(eventId)))
  const category: CategoryDoc = { name: name.trim(), order, bonus: newBonusDetails(name) }
  const batch = writeBatch(db)
  batch.set(categoryRef, category)
  batch.update(doc(db, paths.event(eventId)), { updatedAt: serverTimestamp() })
  await batch.commit()
  return categoryRef.id
}

/**
 * Puts cookies in a bonus category, or takes them out. Array unions and removes, so two
 * admins picking at once both keep their picks.
 */
export async function setBonusCookies(
  eventId: string,
  categoryId: string,
  cookieIds: readonly string[],
  picked: boolean,
): Promise<void> {
  if (cookieIds.length === 0) return
  await updateDoc(doc(db, paths.category(eventId, categoryId)), {
    'bonus.cookieIds': picked ? arrayUnion(...cookieIds) : arrayRemove(...cookieIds),
  })
}

/**
 * Whether a bonus category has every cookie in a normal category, including ones tagged
 * later. Its picks are kept, so turning it off brings them back.
 */
export async function setBonusAllCookies(
  eventId: string,
  categoryId: string,
  allCookies: boolean,
): Promise<void> {
  await updateDoc(doc(db, paths.category(eventId, categoryId)), {
    'bonus.allCookies': allCookies,
  })
}

/**
 * Whether voters pick from the cookies they put 1st in the other categories, as in Best
 * overall. Its picks are kept, so turning it off brings them back.
 */
export async function setBonusFromFirstPlaces(
  eventId: string,
  categoryId: string,
  fromFirstPlaces: boolean,
): Promise<void> {
  await updateDoc(doc(db, paths.category(eventId, categoryId)), {
    'bonus.fromFirstPlaces': fromFirstPlaces,
  })
}

/** Whether a bonus category's points count toward the bakers' totals. */
export async function setBonusInTotal(
  eventId: string,
  categoryId: string,
  inTotal: boolean,
): Promise<void> {
  await updateDoc(doc(db, paths.category(eventId, categoryId)), { 'bonus.inTotal': inTotal })
}

/**
 * Deletes a category. Its cookies stay on their photos without a category, and a photo
 * that was all this category becomes mixed. Allowed even after votes exist (owner
 * decision Q2); those picks simply stop counting.
 */
export async function deleteCategory(
  eventId: string,
  categoryId: string,
  plates: readonly Plate[],
): Promise<void> {
  const batch = writeBatch(db)
  batch.delete(doc(db, paths.category(eventId, categoryId)))
  for (const plate of plates) {
    const tagged: [string, FieldValue | null][] = Object.entries(plate.cookieCategories ?? {})
      .filter(([, id]) => id === categoryId)
      .map(([cookieId]) => [`cookieCategories.${cookieId}`, deleteField()])
    if (plate.categoryId === categoryId) tagged.push(['categoryId', null])
    if (tagged.length > 0) {
      batch.update(doc(db, paths.plate(eventId, plate.id)), Object.fromEntries(tagged))
    }
  }
  await batch.commit()
}

/** Adds an uploaded plate photo after the others; returns its id. */
export async function addPlate(eventId: string, order: number, photo: PlatePhoto): Promise<string> {
  const plateRef = doc(collection(db, paths.plates(eventId)))
  const plate: PlateDoc = { order, photo, cookies: [], cookieCategories: {}, categoryId: null }
  const batch = writeBatch(db)
  batch.set(plateRef, plate)
  batch.update(doc(db, paths.event(eventId)), { updatedAt: serverTimestamp() })
  await batch.commit()
  return plateRef.id
}

/** Deletes a plate photo with its cookies and their bakers. */
export async function deletePlate(eventId: string, plate: Plate): Promise<void> {
  const batch = writeBatch(db)
  batch.delete(doc(db, paths.plate(eventId, plate.id)))
  batch.update(doc(db, paths.setup(eventId)), {
    [`plateBakers.${plate.id}`]: deleteField(),
    ...Object.fromEntries(plate.cookies.map((c) => [`cookieBakers.${c.id}`, deleteField()])),
  })
  await batch.commit()
  await deletePlatePhoto(plate.photo)
}

/**
 * Saves one plate-editor change (`base` → `next`). It's replayed onto the plate as
 * stored now, so another device's edits made meanwhile survive. Cookies the change
 * removed also lose their artist and category.
 */
export async function saveCookies(
  eventId: string,
  plateId: string,
  base: readonly Cookie[],
  next: readonly Cookie[],
): Promise<void> {
  const plateRef = doc(db, paths.plate(eventId, plateId))
  const removedIds = removedCookieIds(base, next)
  await runTransaction(db, async (tx) => {
    const plate = (await tx.get(plateRef)).data() as PlateDoc | undefined
    if (!plate) return
    const cookies = mergeCookieEdits(base, next, plate.cookies)
    const stored = new Set(plate.cookies.map((c) => c.id))
    const kept = new Set(cookies.map((c) => c.id))
    // On a photo imported from a Google Form, new boxes take the next free labels.
    const labels = plate.formLabels
      ? labelNewCookies(
          plate.formLabels,
          Object.fromEntries(
            Object.entries(plate.cookieLabels ?? {}).filter(([id]) => kept.has(id)),
          ),
          cookies.filter((c) => !stored.has(c.id)).map((c) => c.id),
        )
      : {}
    tx.update(plateRef, {
      cookies,
      ...Object.fromEntries(removedIds.map((id) => [`cookieCategories.${id}`, deleteField()])),
      ...(plate.formLabels && {
        ...Object.fromEntries(removedIds.map((id) => [`cookieLabels.${id}`, deleteField()])),
        ...Object.fromEntries(Object.entries(labels).map(([id, l]) => [`cookieLabels.${id}`, l])),
      }),
    })
    if (removedIds.length > 0) {
      tx.update(
        doc(db, paths.setup(eventId)),
        Object.fromEntries(removedIds.map((id) => [`cookieBakers.${id}`, deleteField()])),
      )
    }
  })
}

/** Assigns a cookie to a baker on the event's roster. */
export async function assignBaker(eventId: string, cookieId: string, bakerId: string) {
  await updateDoc(doc(db, paths.setup(eventId)), { [`cookieBakers.${cookieId}`]: bakerId })
}

/** Puts a cookie in a category. */
export async function assignCategory(
  eventId: string,
  plateId: string,
  cookieId: string,
  categoryId: string,
): Promise<void> {
  await updateDoc(doc(db, paths.plate(eventId, plateId)), {
    [`cookieCategories.${cookieId}`]: categoryId,
  })
}

/**
 * Marks a photo as one category's plate (or mixed, with null). Setting a category puts
 * every cookie already on it in that category too.
 */
export async function setPlateCategory(
  eventId: string,
  plate: Plate,
  categoryId: string | null,
): Promise<void> {
  await updateDoc(doc(db, paths.plate(eventId, plate.id)), {
    categoryId,
    ...(categoryId !== null &&
      Object.fromEntries(plate.cookies.map((c) => [`cookieCategories.${c.id}`, categoryId]))),
  })
}

/**
 * Marks a photo as one artist's plate (or mixed, with null). Setting a baker gives them
 * every cookie already on it too.
 */
export async function setPlateBaker(
  eventId: string,
  plate: Plate,
  bakerId: string | null,
): Promise<void> {
  await updateDoc(doc(db, paths.setup(eventId)), {
    [`plateBakers.${plate.id}`]: bakerId ?? deleteField(),
    ...(bakerId !== null &&
      Object.fromEntries(plate.cookies.map((c) => [`cookieBakers.${c.id}`, bakerId]))),
  })
}

/**
 * Moves an event made before plates were separate from categories to the current shape
 * (`legacyMigration`): category photos become plates and assignments by category become
 * `cookieBakers`. Cookie ids stay, so ballots and results still match. Runs once, when an
 * admin opens the event's setup; doing it twice changes nothing.
 */
export async function migrateLegacyEvent(eventId: string): Promise<void> {
  const [categoryIds, plateIds] = await Promise.all([
    getDocs(collection(db, paths.categories(eventId))).then((s) => s.docs.map((d) => d.id)),
    getDocs(collection(db, paths.plates(eventId))).then((s) => s.docs.map((d) => d.id)),
  ])
  const setupRef = doc(db, paths.setup(eventId))
  await runTransaction(db, async (tx) => {
    const read = async <T>(path: string) => {
      const snapshot = await tx.get(doc(db, path))
      return snapshot.exists() ? [{ ...(snapshot.data() as T), id: snapshot.id }] : []
    }
    const categories = (
      await Promise.all(categoryIds.map((id) => read<CategoryDoc>(paths.category(eventId, id))))
    ).flat()
    const plates = (
      await Promise.all(plateIds.map((id) => read<PlateDoc>(paths.plate(eventId, id))))
    ).flat()
    const setup = (await tx.get(setupRef)).data() as SetupDoc | undefined
    if (!isLegacyEvent(categories, setup)) return

    const migration = legacyMigration(categories, setup, plates)
    for (const { id, ...plate } of migration.plates) {
      tx.set(doc(db, paths.plate(eventId, id)), { ...plate, categoryId: null })
    }
    for (const id of migration.categoryIds) {
      tx.update(doc(db, paths.category(eventId, id)), {
        photo: deleteField(),
        cookies: deleteField(),
      })
    }
    tx.set(
      setupRef,
      { cookieBakers: migration.cookieBakers, assignments: deleteField() },
      { merge: true },
    )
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

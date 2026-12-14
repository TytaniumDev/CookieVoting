import {
  paths,
  type CategoryDoc,
  type EventDoc,
  type ImportedResponse,
  type ImportedVotesDoc,
  type PastEventImport,
  type PlateDoc,
  type PlatePhoto,
  type SetupDoc,
} from '@cookie-voting/shared'
import { Timestamp, collection, doc, writeBatch } from 'firebase/firestore'
import { db } from './firebase.ts'
import { storePlatePhoto } from './storage.ts'

/**
 * Makes an event from a past year's Google Form (owner, 2026-12-14): closed, so its
 * results show and nobody can vote, dated when the contest was held. Each question
 * becomes a category with its photo as that category's plate; the admin then boxes the
 * cookies in the order of the labels on the photo and tags their bakers, and the imported
 * votes count as the cookies get their labels. Photos upload first, then every document
 * is written in one batch, so a failed upload leaves no half-made event.
 * `onProgress` gets 0..1 over the uploads. Returns the new event's id.
 */
export async function importPastEvent(
  file: PastEventImport,
  onProgress: (fraction: number) => void,
): Promise<string> {
  const eventRef = doc(collection(db, paths.events))
  const eventId = eventRef.id

  const photos: PlatePhoto[] = []
  for (const [index, category] of file.categories.entries()) {
    const blob = await (await fetch(category.photo)).blob()
    photos.push(
      await storePlatePhoto(eventId, blob, (f) => onProgress((index + f) / file.categories.length)),
    )
  }

  const heldAt = Timestamp.fromDate(new Date(file.heldAt))
  const event: EventDoc<Timestamp> = {
    name: file.name.trim(),
    status: 'closed',
    createdAt: heldAt,
    updatedAt: heldAt,
  }
  const setup: SetupDoc = { bakerIds: [], cookieBakers: {} }
  const batch = writeBatch(db)
  batch.set(eventRef, event)
  batch.set(doc(db, paths.setup(eventId)), setup)

  const plateIds = file.categories.map((category, order) => {
    const categoryRef = doc(collection(db, paths.categories(eventId)))
    const plateRef = doc(collection(db, paths.plates(eventId)))
    const categoryDoc: CategoryDoc = { name: category.name.trim(), order }
    const plate: PlateDoc = {
      order,
      photo: photos[order]!,
      cookies: [],
      cookieCategories: {},
      categoryId: categoryRef.id,
      formLabels: category.labels,
      cookieLabels: {},
    }
    batch.set(categoryRef, categoryDoc)
    batch.set(plateRef, plate)
    return plateRef.id
  })

  const votes: ImportedVotesDoc = {
    responses: file.responses.map((labels): ImportedResponse =>
      Object.fromEntries(
        labels.flatMap((label, index) => (label === null ? [] : [[plateIds[index]!, label]])),
      ),
    ),
  }
  batch.set(doc(db, paths.importedVotes(eventId)), votes)
  await batch.commit()
  return eventId
}

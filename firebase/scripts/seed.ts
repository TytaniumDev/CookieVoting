/**
 * Seeds the local emulators with demo data: an admin, a baker roster, and three events
 * (one per status) whose categories use the plate photos in fixtures/plates.
 *
 *   npm run emulators   # in one terminal
 *   npm run seed        # in another
 *
 * Only ever talks to the emulators: it refuses to run against anything but a demo- project.
 */
import {
  paths,
  type CategoryDoc,
  type EventStatus,
  type PlateDoc,
  type SetupDoc,
  type ViewerDoc,
  type VoteLocation,
  type VotePinDoc,
} from '@cookie-voting/shared'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { getStorage, type Storage } from 'firebase-admin/storage'
import { readFile } from 'node:fs/promises'
import { jpegSize } from './jpegSize.ts'
import { plateBoxes } from './plates.ts'

export const PROJECT_ID = 'demo-cookie-voting'
export const BUCKET = `${PROJECT_ID}.appspot.com`
export const SEED_ADMIN_EMAIL = 'admin@example.com'
/** A second admin, for tests where two people set up one event together. */
export const SEED_CO_ADMIN_EMAIL = 'elf@example.com'

process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080'
process.env.FIREBASE_STORAGE_EMULATOR_HOST ??= '127.0.0.1:9199'
process.env.FIREBASE_AUTH_EMULATOR_HOST ??= '127.0.0.1:9099'

const BAKERS = ['Ann', 'Bob', 'Carmen', 'Dev', 'Elif', 'Frank', 'Grace', 'Hiro']

interface SeedCategory {
  name: string
  /** File in fixtures/plates; the `.json` beside it holds its cookie boxes. */
  photo: string | null
}

interface SeedEvent {
  id: string
  name: string
  status: EventStatus
  categories: SeedCategory[]
  ballotCount: number
}

const EVENTS: SeedEvent[] = [
  {
    id: 'decorating-contest-2025',
    name: 'Christmas Cookie Decorating Contest 2025',
    status: 'voting',
    ballotCount: 12,
    categories: [
      { name: 'Gingerbread People', photo: '4-cookies_people.jpg' },
      { name: 'Stars', photo: '4-cookies_stars.jpg' },
      { name: 'Candy Canes', photo: '5-cookies_candy-canes.jpg' },
      { name: 'Stockings', photo: '5-cookies_stockings.jpg' },
      { name: 'Trees', photo: '6-cookies_trees.jpg' },
      { name: 'Cats', photo: '7-cookies_cats.jpg' },
    ],
  },
  {
    id: 'decorating-contest-2024',
    name: 'Christmas Cookie Decorating Contest 2024',
    status: 'results',
    ballotCount: 20,
    categories: [
      { name: 'Gingerbread', photo: '6-cookies_gingerbread-grey-mat.jpg' },
      { name: 'Mixed Shapes', photo: '9-cookies_mixed-green-mat.jpg' },
    ],
  },
  {
    id: 'holiday-party-2026',
    name: 'Holiday Party 2026',
    status: 'setup',
    ballotCount: 0,
    categories: [
      { name: 'Sugar Cookies', photo: null },
      { name: 'Chocolate', photo: null },
    ],
  },
]

/** Deterministic pseudo-random numbers, so every seed produces the same data. */
function random(initial: number): () => number {
  let state = initial
  return () => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return state / 2 ** 32
  }
}

async function uploadPhoto(storage: Storage, eventId: string, fileName: string) {
  const bytes = await readFile(new URL(`../../fixtures/plates/${fileName}`, import.meta.url))
  const path = paths.platePhoto(eventId, fileName)
  await storage
    .bucket(BUCKET)
    .file(path)
    .save(bytes, {
      contentType: 'image/jpeg',
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    })
  const host = process.env.FIREBASE_STORAGE_EMULATOR_HOST
  const url = `http://${host}/v0/b/${BUCKET}/o/${encodeURIComponent(path)}?alt=media`
  return { path, url, ...jpegSize(bytes) }
}

async function seedEvent(db: Firestore, storage: Storage, event: SeedEvent, bakerIds: string[]) {
  const now = Timestamp.now()
  const next = random(event.id.length * 7919)
  const cookieBakers: Record<string, string> = {}
  const categoryCookies: Record<string, string[]> = {}

  await db.doc(paths.event(event.id)).set({
    name: event.name,
    status: event.status,
    createdAt: now,
    updatedAt: now,
  })

  for (const [order, category] of event.categories.entries()) {
    const categoryId = `cat-${order + 1}`
    const boxes = category.photo ? await plateBoxes(category.photo) : []
    const cookies = boxes.map((box, i) => ({ id: `${categoryId}-cookie-${i + 1}`, box }))
    const doc: CategoryDoc = { name: category.name, order }
    await db.doc(paths.category(event.id, categoryId)).set(doc)
    // Each seeded photo is one category's plate.
    if (category.photo) {
      const plate: PlateDoc = {
        order,
        photo: await uploadPhoto(storage, event.id, category.photo),
        cookies,
        cookieCategories: Object.fromEntries(cookies.map((c) => [c.id, categoryId])),
        categoryId,
      }
      await db.doc(paths.plate(event.id, `plate-${order + 1}`)).set(plate)
    }
    categoryCookies[categoryId] = cookies.map((c) => c.id)
    for (const cookie of cookies) {
      cookieBakers[cookie.id] = bakerIds[Math.floor(next() * bakerIds.length)]!
    }
  }

  const setup: SetupDoc = { bakerIds, cookieBakers }
  await db.doc(paths.setup(event.id)).set(setup)

  for (let v = 0; v < event.ballotCount; v++) {
    const rankings = Object.fromEntries(
      Object.entries(categoryCookies).map(([categoryId, cookieIds]) => [
        categoryId,
        [...cookieIds].sort(() => next() - 0.5).slice(0, 3),
      ]),
    )
    await db.doc(paths.ballot(event.id, `seed-voter-${v + 1}`)).set({ rankings, submittedAt: now })
  }
  await seedVotePins(db, event)
}

// Where the seeded ballots of a live event came from, for the war room map. The last one
// had no location (as with a VPN or an unknown address).
const SEED_PLACES: (VoteLocation | null)[] = [
  ['Seattle', 'Washington', 'WA', 47.61, -122.33],
  ['Austin', 'Texas', 'TX', 30.27, -97.74],
  ['Chicago', 'Illinois', 'IL', 41.88, -87.63],
  ['Austin', 'Texas', 'TX', 30.27, -97.74],
  ['Denver', 'Colorado', 'CO', 39.74, -104.99],
  ['Brooklyn', 'New York', 'NY', 40.68, -73.94],
  ['Portland', 'Oregon', 'OR', 45.52, -122.68],
  ['Atlanta', 'Georgia', 'GA', 33.75, -84.39],
  ['Honolulu', 'Hawaii', 'HI', 21.31, -157.86],
  ['Austin', 'Texas', 'TX', 30.27, -97.74],
  ['Seattle', 'Washington', 'WA', 47.61, -122.33],
].map(([city, region, regionCode, latitude, longitude]) => ({
  city: city as string,
  region: region as string,
  regionCode: regionCode as string,
  country: 'United States',
  countryCode: 'US',
  latitude: latitude as number,
  longitude: longitude as number,
}))
SEED_PLACES.push(null)

async function seedVotePins(db: Firestore, event: SeedEvent) {
  if (event.status === 'setup') return
  const start = Date.now() - event.ballotCount * 60_000
  for (let v = 0; v < event.ballotCount; v++) {
    await db.doc(paths.votePinMarker(event.id, `seed-voter-${v + 1}`)).set({})
    const pin: VotePinDoc<Timestamp> = {
      createdAt: Timestamp.fromMillis(start + v * 60_000),
      location: SEED_PLACES[v % SEED_PLACES.length] ?? null,
    }
    await db.collection(paths.votePins(event.id)).add(pin)
  }
  if (event.status !== 'voting') return
  // People with the voting page open as the seed runs ("here now" on the war room map);
  // they go stale a couple of minutes later, as if they'd closed it.
  const here: [string, string, string, number, number][] = [
    ['Phoenix', 'Arizona', 'AZ', 33.45, -112.07],
    ['Boston', 'Massachusetts', 'MA', 42.36, -71.06],
    ['Austin', 'Texas', 'TX', 30.27, -97.74],
    ['Minneapolis', 'Minnesota', 'MN', 44.98, -93.27],
  ]
  for (const [city, region, regionCode, latitude, longitude] of here) {
    const viewer: ViewerDoc<Timestamp> = {
      lastSeen: Timestamp.now(),
      location: {
        city,
        region,
        regionCode,
        country: 'United States',
        countryCode: 'US',
        latitude,
        longitude,
      },
    }
    await db.collection(paths.viewers(event.id)).add(viewer)
  }
}

export async function seed(): Promise<void> {
  const app = initializeApp({ projectId: PROJECT_ID, storageBucket: BUCKET }, 'seed')
  if (!app.options.projectId?.startsWith('demo-'))
    throw new Error('Refusing to seed a real project')
  const db = getFirestore(app)

  for (const email of [SEED_ADMIN_EMAIL, SEED_CO_ADMIN_EMAIL])
    await db.doc(paths.admin(email)).set({ addedAt: Timestamp.now() })
  const bakerIds = BAKERS.map((name) => name.toLowerCase())
  await Promise.all(
    BAKERS.map((name, i) =>
      db.doc(paths.baker(bakerIds[i]!)).set({ name, createdAt: Timestamp.now() }),
    ),
  )
  const storage = getStorage(app)
  for (const event of EVENTS) await seedEvent(db, storage, event, bakerIds)
}

if (import.meta.main) {
  await seed()
  console.log(`Seeded ${EVENTS.length} events. Admin sign-in: ${SEED_ADMIN_EMAIL}`)
}

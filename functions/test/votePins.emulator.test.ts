// Runs against the emulators (npm run test:emulators).
import { paths, type VotePinDoc } from '@cookie-voting/shared'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { addViewer, recordVotePin } from '../src/votePins.ts'

let app: App
let db: Firestore
let eventId: string
let counter = 0

beforeAll(() => {
  app = initializeApp({ projectId: 'demo-cookie-voting' }, 'vote-pins-test')
  db = getFirestore(app)
})

afterAll(() => deleteApp(app))

beforeEach(async () => {
  eventId = `pins-test-${Date.now()}-${counter++}`
  const now = Timestamp.now()
  await db
    .doc(paths.event(eventId))
    .set({ name: 'Pins', status: 'voting', createdAt: now, updatedAt: now })
})

async function pins(): Promise<VotePinDoc<Timestamp>[]> {
  const snap = await db.collection(paths.votePins(eventId)).get()
  return snap.docs.map((d) => d.data() as VotePinDoc<Timestamp>)
}

describe('recordVotePin', () => {
  it('adds one pin per ballot, with no voter id in it', async () => {
    await db.doc(paths.ballot(eventId, 'v1')).set({ rankings: {}, submittedAt: Timestamp.now() })
    const location = {
      city: 'Milton',
      regionCode: 'WA',
      countryCode: 'US',
      latitude: 47.25,
      longitude: -122.31,
    }

    expect(await recordVotePin(db, eventId, 'v1', location)).toBe('recorded')
    expect(await recordVotePin(db, eventId, 'v1', location)).toBe('already-recorded')

    const all = await pins()
    expect(all).toHaveLength(1)
    expect(all[0]?.location).toEqual(location)
    expect(Object.keys(all[0] ?? {}).sort()).toEqual(['createdAt', 'location'])
    expect(JSON.stringify(all[0])).not.toContain('v1')
  })

  it('records a pin with no location', async () => {
    await db.doc(paths.ballot(eventId, 'v2')).set({ rankings: {}, submittedAt: Timestamp.now() })
    expect(await recordVotePin(db, eventId, 'v2', null)).toBe('recorded')
    expect((await pins())[0]?.location).toBeNull()
  })

  it('adds nothing for someone without a ballot', async () => {
    expect(await recordVotePin(db, eventId, 'nobody', null)).toBe('no-ballot')
    expect(await pins()).toHaveLength(0)
  })
})

describe('addViewer', () => {
  it('adds a visit with a random id, its location and when it was seen', async () => {
    const location = { city: 'Milton', countryCode: 'US', latitude: 47.25, longitude: -122.31 }
    const id = await addViewer(db, eventId, location)
    expect(id).toMatch(/^\w{20}$/)
    const visit = (await db.doc(paths.viewer(eventId, id!)).get()).data()
    expect(visit?.location).toEqual(location)
    expect(visit?.lastSeen).toBeInstanceOf(Timestamp)
    expect(Object.keys(visit ?? {}).sort()).toEqual(['lastSeen', 'location'])
  })

  it("adds nothing for an event that doesn't exist", async () => {
    expect(await addViewer(db, 'no-such-event', null)).toBeNull()
  })
})

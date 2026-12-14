import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestContext,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteDoc,
  doc,
  FieldPath,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore'
import { readFile } from 'node:fs/promises'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

const ADMIN_EMAIL = 'santa@example.com'
let env: RulesTestEnvironment

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cookie-voting-rules',
    firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
  })
})

afterAll(() => env.cleanup())

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, `admins/${ADMIN_EMAIL}`), { addedAt: Timestamp.now() })
    await setDoc(doc(db, 'bakers/ann'), { name: 'Ann', createdAt: Timestamp.now() })
    await seedEvent(db, 'setup-event', 'setup')
    await seedEvent(db, 'voting-event', 'voting')
    await seedEvent(db, 'results-event', 'results')
    await seedEvent(db, 'closed-event', 'closed')
  })
})

type TestFirestore = ReturnType<RulesTestContext['firestore']>

async function seedEvent(db: TestFirestore, eventId: string, status: string) {
  const now = Timestamp.now()
  await setDoc(doc(db, `events/${eventId}`), {
    name: eventId,
    status,
    createdAt: now,
    updatedAt: now,
  })
  await setDoc(doc(db, `events/${eventId}/categories/choc`), { name: 'Chocolate', order: 0 })
  await setDoc(doc(db, `events/${eventId}/plates/p1`), {
    order: 0,
    photo: { path: 'p', url: 'u', width: 10, height: 10 },
    cookies: [],
    cookieCategories: {},
  })
  await setDoc(doc(db, `events/${eventId}/private/setup`), { bakerIds: ['ann'], cookieBakers: {} })
  await setDoc(doc(db, `events/${eventId}/results/live`), { ballotCount: 0 })
  await setDoc(doc(db, `events/${eventId}/whoMadeWhat/live`), { bakers: {}, cookieBakers: {} })
}

const admin = () =>
  env.authenticatedContext('admin-uid', { email: ADMIN_EMAIL, email_verified: true }).firestore()
const adminWithCapitalisedEmail = () =>
  env
    .authenticatedContext('admin-uid', { email: 'Santa@Example.com', email_verified: true })
    .firestore()
const unverifiedAdmin = () =>
  env.authenticatedContext('admin-uid', { email: ADMIN_EMAIL, email_verified: false }).firestore()
const googleUser = () =>
  env
    .authenticatedContext('grinch-uid', { email: 'grinch@example.com', email_verified: true })
    .firestore()
const voter = (uid = 'voter-1') =>
  env.authenticatedContext(uid, { firebase: { sign_in_provider: 'anonymous' } }).firestore()
const anonymous = () => env.unauthenticatedContext().firestore()

const ballot = { rankings: { choc: ['c1', 'c2', 'c3'] }, submittedAt: serverTimestamp() }

describe('admins', () => {
  it('lets a signed-in user read only their own entry', async () => {
    await assertSucceeds(getDoc(doc(admin(), `admins/${ADMIN_EMAIL}`)))
    await assertSucceeds(getDoc(doc(adminWithCapitalisedEmail(), `admins/${ADMIN_EMAIL}`)))
    await assertSucceeds(getDoc(doc(googleUser(), 'admins/grinch@example.com')))
    await assertFails(getDoc(doc(googleUser(), `admins/${ADMIN_EMAIL}`)))
    await assertFails(getDoc(doc(anonymous(), `admins/${ADMIN_EMAIL}`)))
  })

  it('lets only admins add admins', async () => {
    await assertSucceeds(
      setDoc(doc(admin(), 'admins/elf@example.com'), {
        addedAt: serverTimestamp(),
        addedBy: ADMIN_EMAIL,
      }),
    )
    await assertFails(
      setDoc(doc(googleUser(), 'admins/grinch@example.com'), { addedAt: serverTimestamp() }),
    )
    await assertFails(
      setDoc(doc(unverifiedAdmin(), 'admins/elf@example.com'), { addedAt: serverTimestamp() }),
    )
  })

  it('keeps admin ids lowercase and addedAt honest', async () => {
    await assertFails(
      setDoc(doc(admin(), 'admins/Elf@example.com'), { addedAt: serverTimestamp() }),
    )
    await assertFails(setDoc(doc(admin(), 'admins/elf@example.com'), { addedAt: Timestamp.now() }))
  })

  it('lets admins remove other admins, but not themselves', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'admins/elf@example.com'), { addedAt: Timestamp.now() }),
    )
    await assertFails(deleteDoc(doc(googleUser(), 'admins/elf@example.com')))
    await assertFails(deleteDoc(doc(adminWithCapitalisedEmail(), `admins/${ADMIN_EMAIL}`)))
    await assertSucceeds(deleteDoc(doc(admin(), 'admins/elf@example.com')))
  })
})

describe('admin requests', () => {
  const request = { requestedAt: serverTimestamp(), name: 'The Grinch' }

  it('lets a Google user ask for themselves only', async () => {
    await assertSucceeds(setDoc(doc(googleUser(), 'adminRequests/grinch@example.com'), request))
    await assertFails(setDoc(doc(googleUser(), 'adminRequests/elf@example.com'), request))
    await assertFails(setDoc(doc(voter(), 'adminRequests/grinch@example.com'), request))
    await assertFails(
      setDoc(doc(googleUser(), 'adminRequests/grinch@example.com'), {
        ...request,
        approved: true,
      }),
    )
    await assertFails(
      setDoc(doc(googleUser(), 'adminRequests/grinch@example.com'), {
        requestedAt: Timestamp.now(),
      }),
    )
  })

  it('shows requests to admins and the requester, and lets either delete them', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'adminRequests/grinch@example.com'), {
        requestedAt: Timestamp.now(),
      }),
    )
    await assertSucceeds(getDoc(doc(admin(), 'adminRequests/grinch@example.com')))
    await assertSucceeds(getDoc(doc(googleUser(), 'adminRequests/grinch@example.com')))
    await assertFails(getDoc(doc(voter(), 'adminRequests/grinch@example.com')))
    await assertFails(
      updateDoc(doc(googleUser(), 'adminRequests/grinch@example.com'), { name: 'x' }),
    )
    await assertSucceeds(deleteDoc(doc(admin(), 'adminRequests/grinch@example.com')))
  })
})

describe('bakers and private setup', () => {
  it('are admin only', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'bakers/ann')))
    await assertSucceeds(
      setDoc(doc(admin(), 'bakers/bob'), { name: 'Bob', createdAt: serverTimestamp() }),
    )
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/private/setup')))
    for (const db of [googleUser(), voter(), anonymous(), unverifiedAdmin()]) {
      await assertFails(getDoc(doc(db, 'bakers/ann')))
      await assertFails(setDoc(doc(db, 'bakers/bob'), { name: 'Bob' }))
      await assertFails(getDoc(doc(db, 'events/voting-event/private/setup')))
      await assertFails(setDoc(doc(db, 'events/voting-event/private/setup'), { bakerIds: [] }))
    }
  })
})

describe('events, categories and plates', () => {
  it('are publicly readable', async () => {
    await assertSucceeds(getDoc(doc(anonymous(), 'events/setup-event')))
    await assertSucceeds(getDoc(doc(anonymous(), 'events/setup-event/categories/choc')))
    await assertSucceeds(getDoc(doc(anonymous(), 'events/setup-event/plates/p1')))
  })

  it('are writable only by admins', async () => {
    const event = {
      name: 'New',
      status: 'setup',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
    await assertSucceeds(setDoc(doc(admin(), 'events/new'), event))
    await assertFails(setDoc(doc(voter(), 'events/new2'), event))
    await assertFails(updateDoc(doc(googleUser(), 'events/voting-event'), { status: 'results' }))
    await assertFails(setDoc(doc(voter(), 'events/voting-event/categories/x'), { name: 'X' }))
    await assertSucceeds(setDoc(doc(admin(), 'events/voting-event/categories/x'), { name: 'X' }))
    await assertFails(setDoc(doc(voter(), 'events/voting-event/plates/x'), { order: 0 }))
    await assertSucceeds(setDoc(doc(admin(), 'events/voting-event/plates/x'), { order: 0 }))
  })

  it('accepts any status change from an admin, backwards included', async () => {
    await assertSucceeds(updateDoc(doc(admin(), 'events/results-event'), { status: 'setup' }))
    await assertSucceeds(updateDoc(doc(admin(), 'events/results-event'), { status: 'closed' }))
    await assertSucceeds(updateDoc(doc(admin(), 'events/closed-event'), { status: 'results' }))
    await assertFails(updateDoc(doc(admin(), 'events/voting-event'), { status: 'finished' }))
  })

  it('keeps results open while voting is closed', async () => {
    await assertFails(updateDoc(doc(admin(), 'events/closed-event'), { status: 'voting' }))
    await assertFails(updateDoc(doc(admin(), 'events/closed-event'), { status: 'setup' }))
    await assertSucceeds(updateDoc(doc(admin(), 'events/closed-event'), { name: 'Renamed' }))
  })
})

describe('ballots', () => {
  it('can be created once by their owner while voting', async () => {
    const db = voter()
    await assertSucceeds(setDoc(doc(db, 'events/voting-event/ballots/voter-1'), ballot))
    await assertFails(setDoc(doc(db, 'events/voting-event/ballots/voter-1'), ballot))
    await assertFails(deleteDoc(doc(db, 'events/voting-event/ballots/voter-1')))
  })

  it('can be changed by their owner while voting, keeping submittedAt', async () => {
    const path = 'events/voting-event/ballots/voter-1'
    await assertSucceeds(setDoc(doc(voter(), path), ballot))
    const change = { 'rankings.choc': ['c3', 'c2', 'c1'], updatedAt: serverTimestamp() }
    await assertSucceeds(updateDoc(doc(voter(), path), change))
    await assertFails(updateDoc(doc(voter('voter-2'), path), change))
    await assertFails(updateDoc(doc(voter(), path), { ...change, updatedAt: Timestamp.now() }))
    await assertFails(updateDoc(doc(voter(), path), { 'rankings.choc': ['c1'] }))
    await assertFails(updateDoc(doc(voter(), path), { ...change, submittedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(voter(), path), { ...change, extra: true }))
    await assertFails(updateDoc(doc(voter(), path), { ...change, rankings: ['c1'] }))
  })

  it("can't be changed once results are open", async () => {
    const path = 'events/results-event/ballots/voter-1'
    await assertSucceeds(setDoc(doc(voter(), path), ballot))
    await assertFails(
      updateDoc(doc(voter(), path), { 'rankings.choc': ['c3'], updatedAt: serverTimestamp() }),
    )
  })

  it('are still accepted once results are open', async () => {
    await assertSucceeds(setDoc(doc(voter(), 'events/results-event/ballots/voter-1'), ballot))
  })

  it('are rejected once voting has closed', async () => {
    await assertFails(setDoc(doc(voter(), 'events/closed-event/ballots/voter-1'), ballot))
  })

  it('are rejected before voting opens', async () => {
    await assertFails(setDoc(doc(voter(), 'events/setup-event/ballots/voter-1'), ballot))
  })

  it("can't be cast for someone else or by the signed-out", async () => {
    await assertFails(setDoc(doc(voter('voter-2'), 'events/voting-event/ballots/voter-1'), ballot))
    await assertFails(setDoc(doc(anonymous(), 'events/voting-event/ballots/voter-1'), ballot))
  })

  it('must have exactly rankings and a server submittedAt', async () => {
    const path = 'events/voting-event/ballots/voter-1'
    await assertFails(setDoc(doc(voter(), path), { ...ballot, extra: true }))
    await assertFails(setDoc(doc(voter(), path), { ...ballot, submittedAt: Timestamp.now() }))
    await assertFails(setDoc(doc(voter(), path), { ...ballot, rankings: ['c1'] }))
    await assertFails(setDoc(doc(voter(), path), { rankings: ballot.rankings }))
  })

  it('are readable by their owner and admins only', async () => {
    await assertSucceeds(setDoc(doc(voter(), 'events/voting-event/ballots/voter-1'), ballot))
    await assertSucceeds(getDoc(doc(voter(), 'events/voting-event/ballots/voter-1')))
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/ballots/voter-1')))
    await assertFails(getDoc(doc(voter('voter-2'), 'events/voting-event/ballots/voter-1')))
    await assertFails(getDoc(doc(anonymous(), 'events/voting-event/ballots/voter-1')))
  })
})

describe('results', () => {
  it('are hidden from voters until the event shows results', async () => {
    await assertFails(getDoc(doc(voter(), 'events/setup-event/results/live')))
    await assertFails(getDoc(doc(voter(), 'events/voting-event/results/live')))
    await assertSucceeds(getDoc(doc(anonymous(), 'events/results-event/results/live')))
    await assertSucceeds(getDoc(doc(anonymous(), 'events/closed-event/results/live')))
  })

  it('are always readable by admins', async () => {
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/results/live')))
  })

  it('are never written by clients', async () => {
    await assertFails(setDoc(doc(admin(), 'events/voting-event/results/live'), { ballotCount: 99 }))
    await assertFails(
      setDoc(doc(voter(), 'events/results-event/results/live'), { ballotCount: 99 }),
    )
  })
})

describe('who made what', () => {
  const path = (eventId: string) => `events/${eventId}/whoMadeWhat/live`
  const seedBallot = (eventId: string, uid: string, locked: boolean) =>
    env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), `events/${eventId}/ballots/${uid}`), {
        rankings: { choc: ['c1'] },
        submittedAt: Timestamp.now(),
        ...(locked && { lockedAt: Timestamp.now() }),
      }),
    )

  it('is readable before results only by voters who locked their picks', async () => {
    await seedBallot('voting-event', 'locked', true)
    await seedBallot('setup-event', 'locked', true)
    await seedBallot('voting-event', 'open', false)
    await assertSucceeds(getDoc(doc(voter('locked'), path('voting-event'))))
    await assertSucceeds(getDoc(doc(voter('locked'), path('setup-event'))))
    await assertFails(getDoc(doc(voter('open'), path('voting-event'))))
    await assertFails(getDoc(doc(voter('no-ballot'), path('voting-event'))))
    await assertFails(getDoc(doc(anonymous(), path('voting-event'))))
  })

  it('is public once results open, and always readable by admins', async () => {
    await assertSucceeds(getDoc(doc(anonymous(), path('results-event'))))
    await assertSucceeds(getDoc(doc(anonymous(), path('closed-event'))))
    await assertSucceeds(getDoc(doc(admin(), path('voting-event'))))
  })

  it('is never written by clients', async () => {
    await assertFails(setDoc(doc(admin(), path('voting-event')), { bakers: {} }))
    await assertFails(setDoc(doc(voter(), path('voting-event')), { bakers: {} }))
  })
})

describe('locking picks', () => {
  const ballotPath = 'events/voting-event/ballots/voter-1'
  beforeEach(() =>
    env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), ballotPath), {
        rankings: { choc: ['c1'] },
        submittedAt: Timestamp.now(),
      }),
    ),
  )

  it('lets voters lock their own picks, once, without changing them', async () => {
    await assertFails(updateDoc(doc(voter('voter-2'), ballotPath), { lockedAt: serverTimestamp() }))
    await assertFails(
      updateDoc(doc(voter(), ballotPath), {
        lockedAt: serverTimestamp(),
        'rankings.choc': ['c2'],
      }),
    )
    await assertSucceeds(updateDoc(doc(voter(), ballotPath), { lockedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(voter(), ballotPath), { lockedAt: serverTimestamp() }))
  })

  it('stops picks changing once locked', async () => {
    await assertSucceeds(updateDoc(doc(voter(), ballotPath), { lockedAt: serverTimestamp() }))
    await assertFails(
      updateDoc(doc(voter(), ballotPath), {
        'rankings.choc': ['c2'],
        updatedAt: serverTimestamp(),
      }),
    )
  })
})

describe('war room', () => {
  it('lets only admins read vote pins, and nobody write them', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'events/voting-event/votePins/p1'), {
        createdAt: Timestamp.now(),
        location: null,
      }),
    )
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/votePins/p1')))
    await assertFails(getDoc(doc(voter(), 'events/voting-event/votePins/p1')))
    await assertFails(getDoc(doc(anonymous(), 'events/voting-event/votePins/p1')))
    await assertFails(
      setDoc(doc(voter(), 'events/voting-event/votePins/p2'), {
        createdAt: serverTimestamp(),
        location: { city: 'Fake' },
      }),
    )
    await assertFails(
      setDoc(doc(admin(), 'events/voting-event/votePins/p2'), {
        createdAt: serverTimestamp(),
        location: null,
      }),
    )
  })

  it('keeps pin markers unreadable', async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'events/voting-event/votePinMarkers/voter-1'), {}),
    )
    await assertFails(getDoc(doc(admin(), 'events/voting-event/votePinMarkers/voter-1')))
    await assertFails(getDoc(doc(voter(), 'events/voting-event/votePinMarkers/voter-1')))
  })

  it("lets a page refresh only its visit's lastSeen, and only admins read visits", async () => {
    await env.withSecurityRulesDisabled((ctx) =>
      setDoc(doc(ctx.firestore(), 'events/voting-event/viewers/v1'), {
        location: { city: 'Austin' },
        lastSeen: Timestamp.fromMillis(0),
      }),
    )
    const visit = doc(voter(), 'events/voting-event/viewers/v1')
    await assertSucceeds(updateDoc(visit, { lastSeen: serverTimestamp() }))
    await assertFails(updateDoc(visit, { lastSeen: Timestamp.fromMillis(0) }))
    await assertFails(
      updateDoc(visit, { lastSeen: serverTimestamp(), location: { city: 'Paris' } }),
    )
    await assertFails(
      updateDoc(doc(anonymous(), 'events/voting-event/viewers/v1'), {
        lastSeen: serverTimestamp(),
      }),
    )
    // Pages can't make visits (Cloud Functions do), delete them or read them.
    await assertFails(
      setDoc(doc(voter(), 'events/voting-event/viewers/v2'), {
        location: null,
        lastSeen: serverTimestamp(),
      }),
    )
    await assertFails(deleteDoc(visit))
    await assertFails(getDoc(visit))
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/viewers/v1')))
  })
})

describe('voter stats', () => {
  const newStats = () => ({
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    device: { kind: 'phone', os: 'iOS', browser: 'Safari', installed: false, screenWidth: 390 },
    visits: 1,
    loadMs: 2400,
    screenMs: {},
    reviewEdits: 0,
    sendFailures: 0,
    changesAfterSending: 0,
  })

  it('lets a voter make their record and add to it, and only admins read it', async () => {
    const stats = doc(voter(), 'events/voting-event/voterStats/s1')
    await assertSucceeds(setDoc(stats, newStats()))
    await assertSucceeds(
      updateDoc(
        stats,
        new FieldPath('screenMs', 'choc'),
        increment(12_000),
        'visits',
        increment(1),
        'updatedAt',
        serverTimestamp(),
      ),
    )
    await assertSucceeds(
      updateDoc(stats, {
        sentAt: serverTimestamp(),
        sendMs: 800,
        bonusSkipped: 0,
        choseOwn: false,
        updatedAt: serverTimestamp(),
      }),
    )
    // Another voter who knows the id may add to it too: it's a random id only the page has.
    await assertSucceeds(
      updateDoc(doc(voter('voter-2'), 'events/voting-event/voterStats/s1'), {
        reviewEdits: increment(1),
        updatedAt: serverTimestamp(),
      }),
    )
    await assertFails(getDoc(stats))
    await assertFails(deleteDoc(stats))
    await assertSucceeds(getDoc(doc(admin(), 'events/voting-event/voterStats/s1')))
  })

  it('makes records only while voting is open, and only signed in', async () => {
    await assertSucceeds(
      setDoc(doc(voter(), 'events/results-event/voterStats/s1'), {
        ...newStats(),
        choseResults: true,
      }),
    )
    await assertFails(setDoc(doc(voter(), 'events/setup-event/voterStats/s1'), newStats()))
    await assertFails(setDoc(doc(voter(), 'events/closed-event/voterStats/s1'), newStats()))
    await assertFails(setDoc(doc(anonymous(), 'events/voting-event/voterStats/s1'), newStats()))
  })

  it('keeps records to their shape', async () => {
    const stats = doc(voter(), 'events/voting-event/voterStats/s1')
    await assertFails(setDoc(stats, { ...newStats(), uid: 'voter-1' }))
    await assertFails(setDoc(stats, { ...newStats(), startedAt: Timestamp.fromMillis(0) }))
    await assertFails(
      setDoc(stats, {
        ...newStats(),
        device: { ...newStats().device, userAgent: 'Mozilla/5.0 (iPhone)' },
      }),
    )
    await assertSucceeds(setDoc(stats, newStats()))
    await assertFails(
      updateDoc(stats, { startedAt: Timestamp.fromMillis(0), updatedAt: serverTimestamp() }),
    )
    await assertFails(updateDoc(stats, { 'device.kind': 'computer', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(stats, { visits: 'lots', updatedAt: serverTimestamp() }))
    // Every change stamps updatedAt.
    await assertFails(updateDoc(stats, { visits: increment(1) }))
  })
})

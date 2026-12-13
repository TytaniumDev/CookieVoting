import type {
  BallotRankings,
  CategoryDoc,
  EventResults,
  PlateDoc,
  SetupDoc,
  TallyInput,
} from '@cookie-voting/shared'
import {
  cookieBakers,
  cookiesByCategory,
  inDisplayOrder,
  isBonus,
  isFromFirstPlaces,
  eventPlates,
  paths,
  tallyResults,
} from '@cookie-voting/shared'

// Reads what the app stored, straight from the Firestore emulator, so a test can check
// the screens against data it didn't get from them. "Bearer owner" skips the rules;
// the emulator accepts it, production never would.
const base = 'http://127.0.0.1:8080/v1/projects/demo-cookie-voting/databases/(default)/documents'

type Value =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: Value[] } }
  | { mapValue: { fields?: Record<string, Value> } }

interface RestDocument {
  name: string
  fields?: Record<string, Value>
}

function decode(value: Value): unknown {
  if ('stringValue' in value) return value.stringValue
  if ('integerValue' in value) return Number(value.integerValue)
  if ('doubleValue' in value) return value.doubleValue
  if ('booleanValue' in value) return value.booleanValue
  if ('timestampValue' in value) return value.timestampValue
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode)
  if ('mapValue' in value) return decodeFields(value.mapValue.fields)
  return null
}

function decodeFields(fields: Record<string, Value> = {}): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).map(([key, v]) => [key, decode(v)]))
}

async function get(path: string): Promise<unknown> {
  const response = await fetch(`${base}/${path}`, { headers: { Authorization: 'Bearer owner' } })
  if (!response.ok) throw new Error(`GET ${path}: ${response.status} ${await response.text()}`)
  return response.json()
}

const idOf = (doc: RestDocument) => doc.name.split('/').pop()!

async function getDoc<T>(path: string): Promise<T> {
  return decodeFields(((await get(path)) as RestDocument).fields) as T
}

async function listDocs<T>(path: string): Promise<(T & { id: string })[]> {
  const { documents = [] } = (await get(`${path}?pageSize=300`)) as {
    documents?: RestDocument[]
  }
  return documents.map((doc) => ({ ...(decodeFields(doc.fields) as T), id: idOf(doc) }))
}

export interface StoredEvent {
  /** Categories in display order, each with its cookie ids in reading order. */
  categories: TallyInput['categories']
  /** cookieId -> bakerId */
  cookieBakers: Record<string, string>
  /** The event roster: bakerId -> name. */
  bakers: Record<string, string>
  /** Ballots by voter uid. */
  ballots: Record<string, BallotRankings>
}

/** Everything an event's results are computed from, as stored. */
export async function readEvent(eventId: string): Promise<StoredEvent> {
  const categories = await listDocs<CategoryDoc>(paths.categories(eventId))
  const plates = eventPlates(await listDocs<PlateDoc>(paths.plates(eventId)), categories)
  const byCategory = cookiesByCategory(plates, categories)
  const setup = await getDoc<SetupDoc>(paths.setup(eventId))
  const bakers = Object.fromEntries(
    await Promise.all(
      setup.bakerIds.map(
        async (id) => [id, (await getDoc<{ name: string }>(paths.baker(id))).name] as const,
      ),
    ),
  )
  const ballots = await listDocs<{ rankings: BallotRankings }>(paths.ballots(eventId))
  return {
    categories: inDisplayOrder(categories).map((c) => ({
      id: c.id,
      name: c.name,
      cookieIds: (byCategory.get(c.id) ?? []).map((k) => k.id),
      ...(isBonus(c) && { bonus: true, inTotal: c.bonus?.inTotal === true }),
      ...(isFromFirstPlaces(c) && { fromFirstPlaces: true }),
    })),
    cookieBakers: cookieBakers(setup),
    bakers,
    ballots: Object.fromEntries(ballots.map((b) => [b.id, b.rankings])),
  }
}

/** The results an event should show, worked out here from its stored ballots. */
export function expectedResults(event: StoredEvent): EventResults {
  const input: TallyInput = {
    categories: event.categories,
    cookieBakers: event.cookieBakers,
    bakers: event.bakers,
    ballots: Object.values(event.ballots),
  }
  return tallyResults(input)
}

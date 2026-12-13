import { paths, type VoteLocation } from '@cookie-voting/shared'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { isIP } from 'node:net'

/**
 * The voter's address as the request reached Google's front end: the first entry of
 * `X-Forwarded-For` (Cloud Run puts the client first), else the socket's address.
 * Used for the lookup only and never stored.
 */
export function clientIp(
  forwardedFor: string | string[] | undefined,
  socketIp: string | undefined,
): string | null {
  const header = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor
  const first = header?.split(',')[0]?.trim()
  return first || socketIp || null
}

/** Loopback, private and link-local addresses, which no lookup service can place. */
export function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/, '')
  if (isIP(v4) === 4) {
    const [a = 0, b = 0] = v4.split('.').map(Number)
    return (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    )
  }
  const v6 = ip.toLowerCase()
  return v6 === '::1' || v6 === '::' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6)
}

/** The fields asked of ipwho.is; the rest of its answer isn't needed. */
const FIELDS =
  'success,message,city,region,region_code,postal,country,country_code,latitude,longitude,timezone.id'

/** What ipwho.is answers (only the fields asked for). */
export interface IpWhoIsResponse {
  success: boolean
  message?: string
  city?: string
  region?: string
  region_code?: string
  postal?: string
  country?: string
  country_code?: string
  latitude?: number
  longitude?: number
  timezone?: { id?: string }
}

/**
 * Everything the lookup says about where the address is, with missing or empty fields
 * left out (Firestore refuses `undefined`). Null when it says nothing or failed.
 */
export function toVoteLocation(answer: IpWhoIsResponse | null): VoteLocation | null {
  if (!answer?.success) return null
  const location: VoteLocation = {
    latitude: answer.latitude,
    longitude: answer.longitude,
    city: answer.city,
    region: answer.region,
    regionCode: answer.region_code,
    postalCode: answer.postal,
    country: answer.country,
    countryCode: answer.country_code,
    timeZone: answer.timezone?.id,
  }
  const defined = Object.fromEntries(
    Object.entries(location).filter(([, value]) => value !== undefined && value !== ''),
  ) as VoteLocation
  return Object.keys(defined).length > 0 ? defined : null
}

/**
 * Asks ipwho.is (free, no key: 1,000 lookups a day per server address, owner's pick
 * 2026-12-13) roughly where an address is. Only the address is sent. Anything that goes
 * wrong (private address, timeout, rate limit, bad answer) gives null, so the pin just
 * has no location; `onError` hears why.
 */
export async function lookupLocation(
  ip: string | null,
  { fetch: fetchFn = fetch, timeoutMs = 3000, onError = () => {} } = {} as {
    fetch?: typeof fetch
    timeoutMs?: number
    onError?: (reason: string) => void
  },
): Promise<VoteLocation | null> {
  if (ip === null || isIP(ip) === 0 || isPrivateIp(ip)) return null
  try {
    const response = await fetchFn(`https://ipwho.is/${encodeURIComponent(ip)}?fields=${FIELDS}`, {
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      onError(`HTTP ${response.status}`)
      return null
    }
    const answer = (await response.json()) as IpWhoIsResponse
    if (!answer.success) onError(answer.message ?? 'unsuccessful')
    return toVoteLocation(answer)
  } catch (error) {
    onError(String(error))
    return null
  }
}

export type PinOutcome = 'recorded' | 'already-recorded' | 'no-ballot'

/**
 * Adds a war room pin for a voter's ballot, once per ballot. The pin has no voter id; a
 * separate empty marker keyed by uid (never readable by anyone) stops repeats. Voters who
 * haven't sent a ballot get no pin.
 */
export async function recordVotePin(
  db: Firestore,
  eventId: string,
  uid: string,
  location: VoteLocation | null,
): Promise<PinOutcome> {
  const ballot = db.doc(paths.ballot(eventId, uid))
  const marker = db.doc(paths.votePinMarker(eventId, uid))
  const pin = db.collection(paths.votePins(eventId)).doc()
  return db.runTransaction(async (tx) => {
    const [ballotSnap, markerSnap] = await Promise.all([tx.get(ballot), tx.get(marker)])
    if (!ballotSnap.exists) return 'no-ballot'
    if (markerSnap.exists) return 'already-recorded'
    tx.create(marker, {})
    tx.create(pin, { createdAt: FieldValue.serverTimestamp(), location })
    return 'recorded'
  })
}

/**
 * Adds a "here now" visitor to an event's war room, seen now, and returns its random id;
 * null if the event doesn't exist. Nothing in it names the voter.
 */
export async function addViewer(
  db: Firestore,
  eventId: string,
  location: VoteLocation | null,
): Promise<string | null> {
  if (!(await db.doc(paths.event(eventId)).get()).exists) return null
  const viewer = db.collection(paths.viewers(eventId)).doc()
  await viewer.create({ location, lastSeen: FieldValue.serverTimestamp() })
  return viewer.id
}

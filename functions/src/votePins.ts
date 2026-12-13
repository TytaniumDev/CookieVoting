import { paths, type VoteLocation } from '@cookie-voting/shared'
import { FieldValue, type Firestore } from 'firebase-admin/firestore'
import { Reader, type CityResponse } from 'maxmind'
import { readFileSync } from 'node:fs'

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

/**
 * Everything the GeoLite2 City record says about where the address is, in English, with
 * missing fields left out (Firestore refuses `undefined`). Null when it says nothing.
 */
export function toVoteLocation(record: CityResponse | null): VoteLocation | null {
  if (!record) return null
  const subdivision = record.subdivisions?.[0]
  const location: VoteLocation = {
    latitude: record.location?.latitude,
    longitude: record.location?.longitude,
    accuracyRadiusKm: record.location?.accuracy_radius,
    city: record.city?.names.en,
    region: subdivision?.names.en,
    regionCode: subdivision?.iso_code,
    postalCode: record.postal?.code,
    country: record.country?.names.en,
    countryCode: record.country?.iso_code,
    metroCode: record.location?.metro_code,
    timeZone: record.location?.time_zone,
  }
  const defined = Object.fromEntries(
    Object.entries(location).filter(([, value]) => value !== undefined),
  ) as VoteLocation
  return Object.keys(defined).length > 0 ? defined : null
}

/**
 * Looks addresses up in a MaxMind GeoLite2 City database file, read on first use. A
 * missing or unreadable file (local emulators, or a deploy without the MaxMind key)
 * makes every lookup null instead of failing the call.
 */
export class GeoLookup {
  private reader: Reader<CityResponse> | null | undefined
  private readonly file: string
  private readonly onLoadError: (error: unknown) => void

  constructor(file: string, onLoadError: (error: unknown) => void = () => {}) {
    this.file = file
    this.onLoadError = onLoadError
  }

  locate(ip: string | null): VoteLocation | null {
    if (ip === null) return null
    if (this.reader === undefined) {
      try {
        this.reader = new Reader<CityResponse>(readFileSync(this.file))
      } catch (error) {
        this.onLoadError(error)
        this.reader = null
      }
    }
    if (!this.reader) return null
    try {
      return toVoteLocation(this.reader.get(ip))
    } catch {
      // Not an address the reader understands.
      return null
    }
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

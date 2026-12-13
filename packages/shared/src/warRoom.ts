import type { VoteLocation } from './documents.ts'

/** How often an open voter page says it's still there (`PresenceDoc.lastSeen`). */
export const PRESENCE_HEARTBEAT_MS = 60_000
/** A page that hasn't checked in for this long is counted as gone. */
export const PRESENCE_STALE_MS = 2.5 * PRESENCE_HEARTBEAT_MS

/** How many `lastSeen` times (ms) are recent enough to count as open now. */
export function countPresent(lastSeen: readonly number[], now: number): number {
  return lastSeen.filter((t) => now - t < PRESENCE_STALE_MS).length
}

/**
 * Where a pin goes on the map: a city-level guess with coordinates, or null when the
 * database only knew the country (its coordinates are then the country's middle, e.g.
 * a field in Kansas, so a dot there would mislead).
 */
export function mappablePoint(
  location: VoteLocation | null,
): { latitude: number; longitude: number } | null {
  if (!location?.city || location.latitude === undefined || location.longitude === undefined) {
    return null
  }
  return { latitude: location.latitude, longitude: location.longitude }
}

/** "Austin, TX", "Toronto, Canada", "Somewhere in Canada" or "Somewhere unknown". */
export function placeName(location: VoteLocation | null): string {
  if (!location) return 'Somewhere unknown'
  const { city, regionCode, region, country, countryCode } = location
  if (city) {
    if (countryCode === 'US') return regionCode ? `${city}, ${regionCode}` : city
    return country ? `${city}, ${country}` : city
  }
  if (countryCode === 'US' && region) return `Somewhere in ${region}`
  if (country) return `Somewhere in ${country}`
  return 'Somewhere unknown'
}

export interface MapSpot {
  /** Stable for the same place: city plus rounded coordinates. */
  key: string
  name: string
  latitude: number
  longitude: number
  /** In the US, so it goes on the US map (places near the border project onto it too). */
  inUs: boolean
  count: number
  /** Index in the input of the newest pin here (input is oldest first). */
  newest: number
}

/** Pins grouped into one spot per city, oldest first by each spot's first pin. */
export function groupSpots(locations: readonly (VoteLocation | null)[]): MapSpot[] {
  const spots = new Map<string, MapSpot>()
  locations.forEach((location, index) => {
    const point = mappablePoint(location)
    if (!point) return
    const key = `${location?.city}|${point.latitude.toFixed(1)}|${point.longitude.toFixed(1)}`
    const spot = spots.get(key)
    if (spot) {
      spot.count += 1
      spot.newest = index
    } else {
      spots.set(key, {
        key,
        name: placeName(location),
        ...point,
        inUs: location?.countryCode === 'US',
        count: 1,
        newest: index,
      })
    }
  })
  return [...spots.values()]
}

export interface PlaceTally {
  name: string
  count: number
}

/**
 * Ballots per US state (by name) and per other country, most first; ties keep the order
 * they first came in. Pins without a known state or country go under "Unknown".
 */
export function tallyPlaces(locations: readonly (VoteLocation | null)[]): PlaceTally[] {
  const counts = new Map<string, number>()
  for (const location of locations) {
    const name =
      location?.countryCode === 'US'
        ? (location.region ?? 'Unknown')
        : (location?.country ?? 'Unknown')
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
}

import { groupSpots, placeName, tallyPlaces, type VoteLocation } from '@cookie-voting/shared'
import { Card } from '../Card/Card.tsx'
import { UsMap } from '../UsMap/UsMap.tsx'

export interface WarRoomPin {
  id: string
  location: VoteLocation | null
  createdAt: Date
}

export interface WarRoomViewer {
  id: string
  location: VoteLocation | null
}

export interface WarRoomProps {
  /** Ballots in so far (from the live results), or null while loading. */
  ballotCount: number | null
  /** Voter pages open right now, each with roughly where it is; null while loading. */
  viewers: readonly WarRoomViewer[] | null
  /** Map pins, oldest first. Older ballots (and failed lookups) have none. */
  pins: readonly WarRoomPin[]
  /** The current time, for "2 min ago"; ticks in the page. */
  now: Date
}

const relativeTime = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' })

/** "just now", "2 min ago", "1 hr ago". */
function timeAgo(then: Date, now: Date): string {
  const seconds = Math.max(0, (now.getTime() - then.getTime()) / 1000)
  if (seconds < 45) return 'just now'
  if (seconds < 3600) return relativeTime.format(-Math.round(seconds / 60), 'minute')
  if (seconds < 86_400) return relativeTime.format(-Math.round(seconds / 3600), 'hour')
  return relativeTime.format(-Math.round(seconds / 86_400), 'day')
}

function Stat({
  label,
  value,
  live = false,
}: {
  label: string
  value: number | null
  live?: boolean
}) {
  return (
    <Card className="relative text-center">
      {live && (
        // A beating dot in the corner: this one is live to the second.
        <span
          aria-hidden="true"
          className="absolute top-2 right-2 flex size-2 sm:top-3 sm:right-3 sm:size-2.5"
        >
          <span className="absolute inline-flex size-full rounded-full bg-success opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex size-full rounded-full bg-success" />
        </span>
      )}
      <p className="text-sm font-bold text-ink-muted sm:text-base">{label}</p>
      {/* Keyed by value, so each change pops. */}
      <p
        key={value ?? 'loading'}
        className="font-display text-4xl font-semibold text-ink motion-safe:animate-pop sm:text-6xl"
      >
        {value ?? '…'}
      </p>
    </Card>
  )
}

/**
 * The admin war room for right after the voting link goes out: ballots in, voter pages
 * open now, and a US map of roughly where ballots come from (owner, 2026-12-12).
 */
export function WarRoom({ ballotCount, viewers, pins, now }: WarRoomProps) {
  const locations = pins.map((pin) => pin.location)
  const spots = groupSpots(locations)
  const here = groupSpots((viewers ?? []).map((viewer) => viewer.location))
  const newest = pins.length - 1
  const latestSpot = spots.find((spot) => spot.newest === newest) ?? null
  const latestPin = pins.at(-1)
  const places = tallyPlaces(locations)
  const states = new Set(
    locations.flatMap((l) => (l?.countryCode === 'US' && l.region ? [l.region] : [])),
  ).size
  const mostPins = places[0]?.count ?? 0
  const recent = pins.slice(-8).reverse()

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Stat label="Ballots in" value={ballotCount} />
        <Stat label="Voting now" value={viewers?.length ?? null} live />
        <Stat label={states === 1 ? 'State' : 'States'} value={states} />
      </div>

      <Card tone="festive" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-2xl">Where the votes are coming from</h2>
          <p className="text-ink-muted" aria-live="polite">
            {latestPin ? (
              <>
                Latest: <span className="font-bold text-ink">{placeName(latestPin.location)}</span>
              </>
            ) : (
              'Waiting for the first ballot…'
            )}
          </p>
        </div>
        <UsMap spots={spots} latestKey={latestSpot?.key ?? null} here={here} />
        <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-muted">
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-3 rounded-full bg-primary ring-2 ring-snow" />
            Ballot sent
          </li>
          <li className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-3 rounded-full bg-success/50 ring-2 ring-success"
            />
            Has the voting page open
          </li>
        </ul>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-xl">Latest ballots</h2>
          {recent.length === 0 ? (
            <p className="text-ink-muted">New ballots show up here as they come in.</p>
          ) : (
            <ul className="divide-y divide-border">
              {recent.map((pin) => (
                <li key={pin.id} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0 truncate">
                    <span aria-hidden="true">🍪 </span>
                    {placeName(pin.location)}
                  </span>
                  <span className="shrink-0 text-sm text-ink-muted">
                    {timeAgo(pin.createdAt, now)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="space-y-3">
          <h2 className="text-xl">By state</h2>
          {places.length === 0 ? (
            <p className="text-ink-muted">Nothing yet.</p>
          ) : (
            <ul className="space-y-2">
              {places.map((place) => (
                <li key={place.name} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate">{place.name}</span>
                    <span className="font-bold">{place.count}</span>
                  </div>
                  <div aria-hidden="true" className="h-2 rounded-full bg-surface-muted">
                    <div
                      className="h-full rounded-full bg-secondary"
                      style={{ width: `${(place.count / mostPins) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <p className="text-sm text-ink-muted">
        Places are rough guesses from each visitor&apos;s internet address, usually the nearest city
        or the next town over. The address itself is never saved, and nothing here is linked to
        anyone&apos;s votes. Ballots sent before the war room existed aren&apos;t on the map.
        Locations from ipwho.is.
      </p>
    </div>
  )
}

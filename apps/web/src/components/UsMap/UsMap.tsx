import type { MapSpot } from '@cookie-voting/shared'
import {
  MAP_HEIGHT,
  MAP_WIDTH,
  nationPath,
  projectPoint,
  stateBordersPath,
} from './usMapGeometry.ts'

export interface UsMapProps {
  /** One dot per place (`groupSpots`); places outside the US aren't drawn. */
  spots: readonly MapSpot[]
  /** The spot of the newest ballot: drawn gold, on top, with a ripple. */
  latestKey?: string | null
  className?: string
}

/** Dot radius in map units (the map is 975 wide): bigger for places with more ballots. */
function radius(count: number): number {
  return 12 + 6 * Math.sqrt(count - 1)
}

/**
 * A festive map of the US with a dot for each place ballots came from, for the admin
 * war room. Dots grow with their count and pop in as they arrive.
 */
export function UsMap({ spots, latestKey = null, className = '' }: UsMapProps) {
  const placed = spots
    .flatMap((spot) => {
      if (!spot.inUs) return []
      const point = projectPoint(spot.latitude, spot.longitude)
      return point ? [{ spot, x: point[0], y: point[1] }] : []
    })
    // Latest last, so it's drawn on top.
    .sort((a, b) => Number(a.spot.key === latestKey) - Number(b.spot.key === latestKey))
  const total = placed.reduce((sum, { spot }) => sum + spot.count, 0)
  const label =
    placed.length === 0
      ? 'Map of the US with no ballots on it yet'
      : `Map of the US with ${total} ${total === 1 ? 'ballot' : 'ballots'} from ${placed.length} ${placed.length === 1 ? 'place' : 'places'}`

  return (
    <svg
      viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
      role="img"
      aria-label={label}
      className={`block h-auto w-full ${className}`}
    >
      <path d={nationPath} className="fill-secondary-subtle stroke-secondary" strokeWidth={2} />
      <path
        d={stateBordersPath}
        className="fill-none stroke-secondary/40"
        strokeWidth={1}
        strokeLinejoin="round"
      />
      {placed.map(({ spot, x, y }) => {
        const latest = spot.key === latestKey
        const r = radius(spot.count)
        return (
          <g key={spot.key} data-testid="map-spot" data-latest={latest || undefined}>
            <title>{`${spot.name}: ${spot.count} ${spot.count === 1 ? 'ballot' : 'ballots'}`}</title>
            {latest && (
              <circle
                cx={x}
                cy={y}
                r={r}
                className="origin-center fill-accent/50 [transform-box:fill-box] motion-safe:animate-ping"
              />
            )}
            {/* Keyed by count, so each new ballot here pops the dot again. */}
            <circle
              key={spot.count}
              cx={x}
              cy={y}
              r={r}
              strokeWidth={3}
              className={`origin-center stroke-snow [transform-box:fill-box] motion-safe:animate-pop ${
                latest ? 'fill-accent' : 'fill-primary'
              }`}
            />
          </g>
        )
      })}
    </svg>
  )
}

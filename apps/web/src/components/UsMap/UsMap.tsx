import type { MapSpot } from '@cookie-voting/shared'
import { useRef } from 'react'
import { usePanZoom } from '../../lib/usePanZoom.ts'
import { Button } from '../Button/Button.tsx'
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
  /**
   * Where people have the voting page open right now (`groupSpots` of their visits): soft
   * glowing dots under the ballot dots.
   */
  here?: readonly MapSpot[]
  className?: string
}

/** Dot radius in map units (the map is 975 wide): bigger for places with more ballots. */
function radius(count: number): number {
  return 12 + 6 * Math.sqrt(count - 1)
}

/** Spots in the US with where they land on the map. */
function place(spots: readonly MapSpot[]) {
  return spots.flatMap((spot) => {
    if (!spot.inUs) return []
    const point = projectPoint(spot.latitude, spot.longitude)
    return point ? [{ spot, x: point[0], y: point[1] }] : []
  })
}

/** How far in the map zooms: enough to pull apart dots a few towns apart. */
const MAX_ZOOM = 8

/**
 * A festive map of the US with a dot for each place ballots came from, for the admin
 * war room. Dots grow with their count and pop in as they arrive. Pinch (or Ctrl +
 * scroll) to zoom in, and drag to look around; Zoom out goes back to the whole country.
 */
export function UsMap({ spots, latestKey = null, here = [], className = '' }: UsMapProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const { view, zoomed, reset } = usePanZoom(svgRef, { maxScale: MAX_ZOOM })
  // Borders stay as thin on screen at any zoom. Dots grow only with the square root of the
  // zoom, so zooming in pulls nearby dots apart while they get a little easier to see.
  const line = 1 / view.scale
  const dot = 1 / Math.sqrt(view.scale)
  const visiting = place(here)
  const watching = visiting.reduce((sum, { spot }) => sum + spot.count, 0)
  const placed = place(spots)
    // Latest last, so it's drawn on top.
    .sort((a, b) => Number(a.spot.key === latestKey) - Number(b.spot.key === latestKey))
  const total = placed.reduce((sum, { spot }) => sum + spot.count, 0)
  const ballots =
    placed.length === 0
      ? 'no ballots on it yet'
      : `${total} ${total === 1 ? 'ballot' : 'ballots'} from ${placed.length} ${placed.length === 1 ? 'place' : 'places'}`
  const label =
    `Map of the US with ${ballots}` +
    (watching > 0 ? `, and ${watching} ${watching === 1 ? 'person' : 'people'} here now` : '')

  return (
    <div className={`relative ${className}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label={label}
        className={`block h-auto w-full ${zoomed ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <g
          data-testid="map-zoom"
          transform={`translate(${view.x * MAP_WIDTH} ${view.y * MAP_HEIGHT}) scale(${view.scale})`}
        >
          <path
            d={nationPath}
            className="fill-secondary-subtle stroke-secondary"
            strokeWidth={2 * line}
          />
          <path
            d={stateBordersPath}
            className="fill-none stroke-secondary/40"
            strokeWidth={line}
            strokeLinejoin="round"
          />
          {visiting.map(({ spot, x, y }) => (
            <g key={`here-${spot.key}`} data-testid="map-here">
              <title>{`${spot.name}: ${spot.count} here now`}</title>
              <circle
                cx={x}
                cy={y}
                r={(radius(spot.count) + 8) * dot}
                className="fill-success/25 motion-safe:animate-pulse"
              />
              <circle
                cx={x}
                cy={y}
                r={radius(spot.count) * dot}
                className="fill-success/50 stroke-success"
                strokeWidth={2 * dot}
              />
            </g>
          ))}
          {placed.map(({ spot, x, y }) => {
            const latest = spot.key === latestKey
            const r = radius(spot.count) * dot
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
                  strokeWidth={3 * dot}
                  className={`origin-center stroke-snow [transform-box:fill-box] motion-safe:animate-pop ${
                    latest ? 'fill-accent' : 'fill-primary'
                  }`}
                />
              </g>
            )
          })}
        </g>
      </svg>
      {zoomed && (
        <Button variant="secondary" onClick={reset} className="absolute right-2 bottom-2">
          Zoom out
        </Button>
      )}
    </div>
  )
}

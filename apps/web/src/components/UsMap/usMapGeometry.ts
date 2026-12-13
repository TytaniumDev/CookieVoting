import { geoAlbersUsa, geoPath } from 'd3-geo'
import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
// US Census state outlines, already projected (Albers USA, Alaska and Hawaii inset) to a
// 975 × 610 canvas. ISC licence (us-atlas).
import statesAlbers from 'us-atlas/states-albers-10m.json'

export const MAP_WIDTH = 975
export const MAP_HEIGHT = 610

const topology = statesAlbers as unknown as Topology<{
  states: GeometryCollection
  nation: GeometryCollection
}>
// The shapes are already projected, so the path generator draws them as they are.
const draw = geoPath()

/** The whole country's outline, as SVG path data. */
export const nationPath = draw(feature(topology, topology.objects.nation)) ?? ''
/** The lines between states (not the coast), as SVG path data. */
export const stateBordersPath =
  draw(mesh(topology, topology.objects.states, (a, b) => a !== b)) ?? ''

// The projection us-atlas used, so coordinates land on the same canvas.
const projection = geoAlbersUsa().scale(1300).translate([487.5, 305])

/** Where a coordinate falls on the map, or null outside the US (and its insets). */
export function projectPoint(latitude: number, longitude: number): [number, number] | null {
  return projection([longitude, latitude])
}

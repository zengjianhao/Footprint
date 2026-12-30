import { geoBounds, geoPath } from 'd3-geo'
import type { GeoPath, GeoPermissibleObjects, GeoProjection } from 'd3-geo'
import type { Feature, Geometry, MultiLineString, Polygon } from 'geojson'
import type { InsetModel } from './types'

export interface InsetLand {
  key: string
  feature: Feature
}

export interface LonLatBounds {
  west: number
  south: number
  east: number
  north: number
}

export interface InsetSize {
  width: number
  height: number
  margin: number
  padding: number
  gap: number
}

export interface InsetLayout {
  x: number
  y: number
  height: number
}

type Bounds = [[number, number], [number, number]]

export function boundsPolygon(b: LonLatBounds): Polygon {
  return {
    type: 'Polygon',
    coordinates: [
      [
        [b.west, b.south],
        [b.west, b.north],
        [b.east, b.north],
        [b.east, b.south],
        [b.west, b.south],
      ],
    ],
  }
}

export function intersectsBounds(feature: Feature, b: LonLatBounds): boolean {
  const [[west, south], [east, north]] = geoBounds(feature)
  return east >= b.west && west <= b.east && north >= b.south && south <= b.north
}

export function polygonsOf(geometry: Geometry): Polygon[] {
  if (geometry.type === 'Polygon') return [geometry]
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.map((coordinates) => ({ type: 'Polygon', coordinates }))
  }
  return []
}

export function layoutInset(
  path: GeoPath,
  features: readonly Feature[],
  decorations: readonly Polygon[],
  mapWidth: number,
  fittedHeight: number,
  size: InsetSize,
): InsetLayout {
  const x = mapWidth - size.width - size.margin
  const reachesColumn = (bounds: Bounds) => bounds[1][0] >= x - size.gap

  let top = 0
  for (const feature of features) {
    for (const polygon of polygonsOf(feature.geometry)) {
      const bounds = path.bounds(polygon)
      if (!reachesColumn(bounds) || bounds[0][1] >= fittedHeight) continue
      top = Math.max(top, bounds[1][1] + size.gap)
    }
  }

  const decorationBounds = decorations
    .map((polygon) => path.bounds(polygon))
    .filter(reachesColumn)
    .sort((a, b) => a[0][1] - b[0][1])
  for (const bounds of decorationBounds) {
    if (bounds[0][1] < top) top = Math.max(top, bounds[1][1] + size.gap)
  }

  const height = Math.max(fittedHeight, Math.ceil(top + size.height + size.margin))
  return { x, y: height - size.height - size.margin, height }
}

export interface InsetContentSpec {
  projection: GeoProjection
  region: LonLatBounds
  size: InsetSize
  label: string
  land: readonly InsetLand[]
  borders: MultiLineString | null
  decoration?: GeoPermissibleObjects
}

export function buildInsetContent(spec: InsetContentSpec, layout: InsetLayout): InsetModel {
  const { width, height, padding } = spec.size
  const projection = spec.projection.fitExtent(
    [
      [padding, padding],
      [width - padding, height - padding],
    ],
    boundsPolygon(spec.region),
  )
  const path = geoPath(projection)
  return {
    x: layout.x,
    y: layout.y,
    width,
    height,
    label: spec.label,
    units: spec.land.map(({ key, feature }) => ({ key, d: path(feature) ?? '' })),
    bordersD: spec.borders ? (path(spec.borders) ?? '') : '',
    decorationD: spec.decoration ? (path(spec.decoration) ?? '') : undefined,
  }
}

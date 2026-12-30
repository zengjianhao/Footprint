import { feature, mesh } from 'topojson-client'
import type { GeometryObject } from 'topojson-specification'
import { indexByKey } from './indexByKey'
import { boundsPolygon, buildInsetContent, intersectsBounds, layoutInset } from './inset'
import type { InsetSize, LonLatBounds } from './inset'
import { createJapanProjection, japanProjection } from './projection'
import type {
  JapanModel,
  JapanTopology,
  Prefecture,
  PrefectureFeatureCollection,
  PrefectureProperties,
  PrefecturesCollection,
} from './types'

const MAIN_REGION: LonLatBounds = { west: 128.6, south: 30.2, east: 149, north: 45.7 }
const INSET_REGION: LonLatBounds = { west: 123, south: 24, east: 130.6, north: 28.7 }
const INSET_SIZE: InsetSize = { width: 260, height: 175, margin: 12, padding: 6, gap: 8 }

function prefecturePropertiesOf(geometry: GeometryObject): PrefectureProperties | undefined {
  return geometry.properties as PrefectureProperties | undefined
}

export function buildJapan(topology: JapanTopology): JapanModel {
  const prefecturesObject = topology.objects.prefectures
  const collection: PrefectureFeatureCollection = feature(topology, prefecturesObject)
  const fitted = createJapanProjection(boundsPolygon(MAIN_REGION))
  const { projection, path, width } = fitted

  const units: Prefecture[] = collection.features.map((f) => {
    const p = f.properties
    return {
      key: p.code,
      name: p.name,
      subtitle: `${p.nameJa} · ${p.region}地方`,
      code: p.code,
      nameJa: p.nameJa,
      region: p.region,
      feature: f,
      d: path(f) ?? '',
    }
  })

  const minor = mesh(topology, prefecturesObject, (a, b) => a !== b)
  const major = mesh(topology, prefecturesObject, (a, b) => a === b)

  const layout = layoutInset(path, collection.features, [], width, fitted.height, INSET_SIZE)
  const insetLand = collection.features.filter((f) => intersectsBounds(f, INSET_REGION))
  const insetCodes = new Set(insetLand.map((f) => f.properties.code))
  const insetSubset: PrefecturesCollection = {
    type: 'GeometryCollection',
    geometries: prefecturesObject.geometries.filter((g) =>
      insetCodes.has(prefecturePropertiesOf(g)?.code ?? ''),
    ),
  }

  return {
    units,
    byKey: indexByKey(units),
    borders: [
      { d: path(minor) ?? '', kind: 'minor' },
      { d: path(major) ?? '', kind: 'major' },
    ],
    inset: buildInsetContent(
      {
        projection: japanProjection(),
        region: INSET_REGION,
        size: INSET_SIZE,
        label: '南西诸岛',
        land: insetLand.map((f) => ({ key: f.properties.code, feature: f })),
        borders: mesh(topology, insetSubset),
      },
      layout,
    ),
    width,
    height: layout.height,
    projection,
    path,
  }
}

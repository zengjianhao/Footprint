import { feature, mesh } from 'topojson-client'
import type { GeometryObject } from 'topojson-specification'
import { indexByKey } from './indexByKey'
import { buildInsetContent, intersectsBounds, layoutInset, polygonsOf } from './inset'
import type { InsetSize, LonLatBounds } from './inset'
import { chinaProjection, createChinaProjection } from './projection'
import type {
  ChinaModel,
  ChinaTopology,
  CitiesCollection,
  City,
  CityFeature,
  CityFeatureCollection,
  CityProperties,
} from './types'

const SANSHA_ADCODE = '460300'
const INSET_REGION: LonLatBounds = { west: 106, south: 2, east: 124, north: 24 }
const INSET_SIZE: InsetSize = { width: 140, height: 176, margin: 12, padding: 6, gap: 8 }

function cityPropertiesOf(geometry: GeometryObject): CityProperties | undefined {
  return geometry.properties as CityProperties | undefined
}

function provinceOf(geometry: GeometryObject): string | undefined {
  return cityPropertiesOf(geometry)?.province
}

function isMajorBorder(a: GeometryObject, b: GeometryObject): boolean {
  return a === b || provinceOf(a) !== provinceOf(b)
}

function isMinorBorder(a: GeometryObject, b: GeometryObject): boolean {
  return a !== b && provinceOf(a) === provinceOf(b)
}

export function buildChina(topology: ChinaTopology): ChinaModel {
  const citiesObject = topology.objects.cities
  const collection: CityFeatureCollection = feature(topology, citiesObject)
  const mainland: CityFeature[] = collection.features.filter(
    (f) => f.properties.adcode !== SANSHA_ADCODE,
  )
  const fitted = createChinaProjection({ type: 'FeatureCollection', features: mainland })
  const { projection, path, width } = fitted

  const units: City[] = collection.features.map((f) => {
    const p = f.properties
    return {
      key: p.adcode,
      name: p.name,
      subtitle: p.provinceName === p.name ? undefined : p.provinceName,
      adcode: p.adcode,
      province: p.province,
      provinceName: p.provinceName,
      center: p.center,
      feature: f,
      d: path(f) ?? '',
    }
  })

  const minor = mesh(topology, citiesObject, isMinorBorder)
  const major = mesh(topology, citiesObject, isMajorBorder)
  const dashLine = feature(topology, topology.objects.dashLine)

  const layout = layoutInset(
    path,
    mainland,
    dashLine.features.flatMap((f) => polygonsOf(f.geometry)),
    width,
    fitted.height,
    INSET_SIZE,
  )
  const insetLand = collection.features.filter((f) => intersectsBounds(f, INSET_REGION))
  const insetCodes = new Set(insetLand.map((f) => f.properties.adcode))
  const insetSubset: CitiesCollection = {
    type: 'GeometryCollection',
    geometries: citiesObject.geometries.filter((g) =>
      insetCodes.has(cityPropertiesOf(g)?.adcode ?? ''),
    ),
  }

  return {
    units,
    byKey: indexByKey(units),
    borders: [
      { d: path(minor) ?? '', kind: 'minor' },
      { d: path(major) ?? '', kind: 'major' },
    ],
    decorations: [{ d: path(dashLine) ?? '', kind: 'dash-line' }],
    inset: buildInsetContent(
      {
        projection: chinaProjection(),
        region: INSET_REGION,
        size: INSET_SIZE,
        label: '南海诸岛',
        land: insetLand.map((f) => ({ key: f.properties.adcode, feature: f })),
        borders: mesh(topology, insetSubset, isMajorBorder),
        decoration: dashLine,
      },
      layout,
    ),
    width,
    height: layout.height,
    projection,
    path,
  }
}

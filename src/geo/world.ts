import { feature, mesh } from 'topojson-client'
import { identifyCountry } from './countryKey'
import { indexByKey } from './indexByKey'
import { resolveCountryName } from './names'
import { createWorldProjection } from './projection'
import type {
  CountriesCollection,
  Country,
  CountryFeatureCollection,
  WorldModel,
  WorldTopology,
} from './types'

const ANTARCTICA_ID = '010'

export function buildWorld(topology: WorldTopology): WorldModel {
  const countriesObject: CountriesCollection = {
    type: 'GeometryCollection',
    geometries: topology.objects.countries.geometries.filter((g) => g.id !== ANTARCTICA_ID),
  }

  const collection: CountryFeatureCollection = feature(topology, countriesObject)
  const { projection, path, width, height } = createWorldProjection(collection)

  const units: Country[] = collection.features.map((f) => {
    const { key, isoNumeric } = identifyCountry(f)
    const nameEn = f.properties.name
    return {
      key,
      isoNumeric,
      nameEn,
      name: resolveCountryName(nameEn, isoNumeric),
      feature: f,
      d: path(f) ?? '',
    }
  })

  const borders = mesh(topology, countriesObject, (a, b) => a !== b)

  return {
    units,
    byKey: indexByKey(units),
    borders: [{ d: path(borders) ?? '', kind: 'minor' }],
    width,
    height,
    projection,
    path,
  }
}

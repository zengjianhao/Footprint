import type { CountryFeature } from './types'

const KEY_OVERRIDES_BY_NAME: Readonly<Record<string, string>> = {
  'Ashmore and Cartier Is.': 'name:Ashmore and Cartier Is.',
}

export interface CountryIdentity {
  key: string
  isoNumeric?: string
}

export function identifyCountry(feature: CountryFeature): CountryIdentity {
  const nameEn = feature.properties.name
  const override = KEY_OVERRIDES_BY_NAME[nameEn]
  if (override !== undefined) return { key: override }
  if (feature.id != null) {
    const isoNumeric = String(feature.id)
    return { key: isoNumeric, isoNumeric }
  }
  return { key: `name:${nameEn}` }
}

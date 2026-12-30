import adminCatalogJson from './admin/admin-catalog.json'
import { fetchJson } from './fetchJson'
import { cachedLoader, useAsync } from './useAsync'

export interface AdminRegionItem {
  /** 统一高亮主键：CN-330000 / US-CA / JP-13 */
  key: string
  /** 原始主键：330000 / US-CA / JP-13 */
  rawKey: string
  name: string
  shortName: string
  abbr?: string
  region?: string
  center: [number, number]
  bounds: [number, number, number, number]
}

export interface AdminCatalog {
  china: AdminRegionItem[]
  us: AdminRegionItem[]
  japan: AdminRegionItem[]
}

export const ADMIN_CATALOG: AdminCatalog = adminCatalogJson as unknown as AdminCatalog

export interface CountryVisitedMeta {
  key: string
  alpha2: string
  name: string
  poiCount: number
  cityCount: number
}

export interface FootprintCity {
  id: string
  name: string
  country: string
  countryAlpha2: string
  countryKey: string | null
  chinaAdcode: string | null
  chinaProvince: string | null
  japanCode: string | null
  usCode: string | null
  poisTotal: number
  poisLocated: number
  /** [lng, lat] */
  center: [number, number] | null
  /** [minLng, minLat, maxLng, maxLat] */
  bounds: [number, number, number, number] | null
  notionUrl: string
}

export interface FootprintPoi {
  id: string
  name: string
  cityId: string | null
  cityName: string
  country: string
  lat: number
  lng: number
  status: string
  countryKey: string | null
  chinaAdcode: string | null
  chinaProvince: string | null
  japanCode: string | null
  usCode: string | null
  notionUrl: string
}

export interface UnlocatedPoi {
  id: string
  name: string
  cityId: string | null
  cityName: string
  country: string
  notionUrl: string
}

export interface FootprintDataset {
  generatedAt: string
  stats: {
    countries: number
    cities: number
    poisTotal: number
    poisLocated: number
    poisPending: number
    chinaProvinces: number
    usStates: number
    japanPrefectures: number
  }
  visited: {
    countries: string[]
    countriesMeta: CountryVisitedMeta[]
    provinces: {
      china: string[]
      us: string[]
      japan: string[]
    }
    poiCountByProvince: {
      china: Record<string, number>
      us: Record<string, number>
      japan: Record<string, number>
    }
    units: {
      china: string[]
      japan: string[]
      us: string[]
    }
    poiCountByCountry: Record<string, number>
    poiCountByUnit: {
      china: Record<string, number>
      japan: Record<string, number>
      us: Record<string, number>
    }
  }
  cities: FootprintCity[]
  pois: FootprintPoi[]
  unlocated: UnlocatedPoi[]
}

export const EMPTY_FOOTPRINTS: FootprintDataset = {
  generatedAt: '',
  stats: {
    countries: 0,
    cities: 0,
    poisTotal: 0,
    poisLocated: 0,
    poisPending: 0,
    chinaProvinces: 0,
    usStates: 0,
    japanPrefectures: 0,
  },
  visited: {
    countries: [],
    countriesMeta: [],
    provinces: { china: [], us: [], japan: [] },
    poiCountByProvince: { china: {}, us: {}, japan: {} },
    units: { china: [], japan: [], us: [] },
    poiCountByCountry: {},
    poiCountByUnit: { china: {}, japan: {}, us: {} },
  },
  cities: [],
  pois: [],
  unlocated: [],
}

export const loadFootprints = cachedLoader<FootprintDataset>(async () => {
  const url = `${import.meta.env.BASE_URL}data/footprints.json`
  try {
    return await fetchJson<FootprintDataset>(url, 'footprint data')
  } catch {
    return EMPTY_FOOTPRINTS
  }
})

export function useFootprints() {
  return useAsync(loadFootprints)
}

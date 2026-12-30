import type { GeoPath, GeoProjection } from 'd3-geo'
import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { GeometryCollection, Topology } from 'topojson-specification'

/** 2D 打卡地图上的最小单元：全球为国家、中国为地级市、日本为都道府县 */
export interface MapUnit {
  key: string
  name: string
  subtitle?: string
  /** 仅中国地级市拥有：所属省级代码（用于左侧省份悬停联动） */
  province?: string
  d: string
}

export interface BorderLayer {
  d: string
  kind: 'minor' | 'major'
}

export interface DecorationLayer {
  d: string
  kind: 'dash-line'
}

export interface InsetUnit {
  key: string
  d: string
}

export interface InsetModel {
  x: number
  y: number
  width: number
  height: number
  label: string
  units: InsetUnit[]
  bordersD: string
  decorationD?: string
}

export interface MapModel<U extends MapUnit = MapUnit> {
  units: U[]
  byKey: ReadonlyMap<string, U>
  borders: BorderLayer[]
  decorations?: DecorationLayer[]
  width: number
  height: number
  projection: GeoProjection
  path: GeoPath
  inset?: InsetModel
}

// ---------- 世界地图（world-atlas） ----------

export type CountryProperties = { name: string }
export type CountriesCollection = GeometryCollection<CountryProperties>
export type WorldTopology = Topology<{ countries: CountriesCollection }>
export type CountryFeature = Feature<Geometry, CountryProperties>
export type CountryFeatureCollection = FeatureCollection<Geometry, CountryProperties>

export interface Country extends MapUnit {
  isoNumeric?: string
  nameEn: string
  feature: CountryFeature
}

export type WorldModel = MapModel<Country>

// ---------- 中国地级市地图（src/data/china/china-cities.json） ----------

export type CityProperties = {
  adcode: string
  name: string
  province: string
  provinceName: string
  center: [number, number]
}
export type CitiesCollection = GeometryCollection<CityProperties>
export type ChinaTopology = Topology<{ cities: CitiesCollection; dashLine: GeometryCollection }>
export type CityFeature = Feature<Geometry, CityProperties>
export type CityFeatureCollection = FeatureCollection<Geometry, CityProperties>

export interface City extends MapUnit {
  adcode: string
  province: string
  provinceName: string
  center: [number, number]
  feature: CityFeature
}

export type ChinaModel = MapModel<City>

// ---------- 日本都道府县地图（src/data/japan/japan-prefectures.json） ----------

export type PrefectureProperties = {
  code: string
  name: string
  nameJa: string
  nameEn: string
  region: string
}
export type PrefecturesCollection = GeometryCollection<PrefectureProperties>
export type JapanTopology = Topology<{ prefectures: PrefecturesCollection }>
export type PrefectureFeature = Feature<Geometry, PrefectureProperties>
export type PrefectureFeatureCollection = FeatureCollection<Geometry, PrefectureProperties>

export interface Prefecture extends MapUnit {
  code: string
  nameJa: string
  region: string
  feature: PrefectureFeature
}

export type JapanModel = MapModel<Prefecture>

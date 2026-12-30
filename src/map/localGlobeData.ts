import type { Feature, FeatureCollection, Geometry, MultiLineString, Point, Polygon } from 'geojson'
import { feature } from 'topojson-client'
import worldAtlas110 from 'world-atlas/countries-110m.json'
import worldData50Url from 'world-atlas/countries-50m.json?url'
import adminPolygonsUrl from '../data/admin/admin-polygons.json?url'
import adminBordersUrl from '../data/admin/cn-us-borders.json?url'
import worldCountryLabelsJson from '../data/admin/world-country-labels.json'
import { fetchJson } from '../data/fetchJson'
import { ADMIN_CATALOG } from '../data/footprints'
import type { WorldTopology } from '../geo/types'

/**
 * 中国 34 省级行政区 + 美国 51 州级行政区中文名锚点（高德式大行政区划展示）：
 * 经过视觉重心微调（河北/北京、甘肃/青海、广东/港澳、佛罗里达等均避开拥挤与海岸）。
 */
const CN_US_ADMIN_LABELS: ReadonlyArray<{
  name: string
  coord: [number, number]
  rank: number
}> = [
  // 中国 34 省级行政区
  { name: '北京市', coord: [116.41, 40.18], rank: 1 },
  { name: '上海市', coord: [121.47, 31.23], rank: 1 },
  { name: '广东省', coord: [113.42, 23.58], rank: 1 },
  { name: '江苏省', coord: [119.52, 33.05], rank: 1 },
  { name: '浙江省', coord: [120.15, 29.15], rank: 1 },
  { name: '四川省', coord: [102.7, 30.62], rank: 1 },
  { name: '新疆维吾尔自治区', coord: [85.2, 41.2], rank: 1 },
  { name: '西藏自治区', coord: [88.55, 31.54], rank: 1 },
  { name: '内蒙古自治区', coord: [113.8, 43.3], rank: 1 },
  { name: '黑龙江省', coord: [127.92, 47.79], rank: 1 },
  { name: '云南省', coord: [101.49, 24.96], rank: 1 },
  { name: '山东省', coord: [118.2, 36.36], rank: 2 },
  { name: '河南省', coord: [113.62, 33.87], rank: 2 },
  { name: '湖北省', coord: [112.28, 30.98], rank: 2 },
  { name: '湖南省', coord: [111.72, 27.6], rank: 2 },
  { name: '陕西省', coord: [108.85, 35.15], rank: 2 },
  { name: '青海省', coord: [96.04, 35.68], rank: 2 },
  { name: '甘肃省', coord: [103.6, 36.3], rank: 2 },
  { name: '福建省', coord: [118.0, 26.05], rank: 2 },
  { name: '台湾省', coord: [120.97, 23.74], rank: 2 },
  { name: '河北省', coord: [115.2, 38.35], rank: 2 },
  { name: '辽宁省', coord: [122.59, 41.28], rank: 2 },
  { name: '吉林省', coord: [126.24, 43.67], rank: 2 },
  { name: '安徽省', coord: [117.24, 31.81], rank: 2 },
  { name: '江西省', coord: [115.72, 27.6], rank: 2 },
  { name: '山西省', coord: [112.28, 37.55], rank: 2 },
  { name: '广西壮族自治区', coord: [108.79, 23.82], rank: 2 },
  { name: '贵州省', coord: [106.87, 26.81], rank: 2 },
  { name: '重庆市', coord: [107.75, 30.05], rank: 2 },
  { name: '海南省', coord: [109.75, 19.19], rank: 2 },
  { name: '宁夏回族自治区', coord: [106.17, 37.26], rank: 3 },
  { name: '天津市', coord: [117.42, 39.28], rank: 3 },
  { name: '香港特别行政区', coord: [114.3, 22.18], rank: 3 },
  { name: '澳门特别行政区', coord: [113.35, 22.02], rank: 4 },

  // 美国 50 州 + 华盛顿特区
  { name: '加利福尼亚州', coord: [-119.47, 37.19], rank: 1 },
  { name: '得克萨斯州', coord: [-99.32, 31.46], rank: 1 },
  { name: '纽约州', coord: [-75.51, 42.94], rank: 1 },
  { name: '佛罗里达州', coord: [-81.65, 28.2], rank: 1 },
  { name: '华盛顿州', coord: [-120.44, 47.38], rank: 1 },
  { name: '阿拉斯加州', coord: [-152.55, 64.23], rank: 1 },
  { name: '伊利诺伊州', coord: [-89.2, 40.04], rank: 2 },
  { name: '宾夕法尼亚州', coord: [-77.8, 40.88], rank: 2 },
  { name: '俄亥俄州', coord: [-82.79, 40.29], rank: 2 },
  { name: '佐治亚州', coord: [-83.44, 32.64], rank: 2 },
  { name: '密歇根州', coord: [-84.62, 43.47], rank: 2 },
  { name: '北卡罗来纳州', coord: [-79.36, 35.55], rank: 2 },
  { name: '内华达州', coord: [-116.63, 39.33], rank: 2 },
  { name: '亚利桑那州', coord: [-111.66, 34.27], rank: 2 },
  { name: '科罗拉多州', coord: [-105.55, 39.0], rank: 2 },
  { name: '俄勒冈州', coord: [-120.56, 43.93], rank: 2 },
  { name: '蒙大拿州', coord: [-109.63, 47.05], rank: 2 },
  { name: '明尼苏达州', coord: [-94.31, 46.28], rank: 2 },
  { name: '新墨西哥州', coord: [-106.11, 34.41], rank: 2 },
  { name: '犹他州', coord: [-111.67, 39.31], rank: 2 },
  { name: '怀俄明州', coord: [-107.55, 43.0], rank: 2 },
  { name: '爱达荷州', coord: [-114.61, 44.1], rank: 2 },
  { name: '堪萨斯州', coord: [-98.38, 38.49], rank: 2 },
  { name: '内布拉斯加州', coord: [-99.79, 41.54], rank: 2 },
  { name: '南达科他州', coord: [-100.23, 44.44], rank: 2 },
  { name: '北达科他州', coord: [-100.47, 47.45], rank: 2 },
  { name: '俄克拉何马州', coord: [-97.49, 35.59], rank: 2 },
  { name: '密苏里州', coord: [-92.46, 38.36], rank: 2 },
  { name: '艾奥瓦州', coord: [-93.5, 42.08], rank: 2 },
  { name: '威斯康星州', coord: [-89.99, 44.62], rank: 2 },
  { name: '印第安纳州', coord: [-86.28, 39.89], rank: 2 },
  { name: '肯塔基州', coord: [-85.3, 37.54], rank: 2 },
  { name: '田纳西州', coord: [-86.35, 35.86], rank: 2 },
  { name: '弗吉尼亚州', coord: [-78.89, 37.52], rank: 2 },
  { name: '阿拉巴马州', coord: [-86.83, 32.78], rank: 2 },
  { name: '密西西比州', coord: [-89.67, 32.74], rank: 2 },
  { name: '阿肯色州', coord: [-92.44, 34.89], rank: 2 },
  { name: '路易斯安那州', coord: [-92.2, 31.1], rank: 2 },
  { name: '南卡罗来纳州', coord: [-80.89, 33.91], rank: 2 },
  { name: '缅因州', coord: [-69.24, 45.35], rank: 2 },
  { name: '夏威夷州', coord: [-155.52, 19.6], rank: 2 },
  { name: '马萨诸塞州', coord: [-71.82, 42.27], rank: 3 },
  { name: '新泽西州', coord: [-74.66, 40.18], rank: 3 },
  { name: '西弗吉尼亚州', coord: [-80.63, 38.64], rank: 3 },
  { name: '马里兰州', coord: [-76.76, 39.04], rank: 3 },
  { name: '佛蒙特州', coord: [-72.67, 44.07], rank: 3 },
  { name: '新罕布什尔州', coord: [-71.58, 43.68], rank: 3 },
  { name: '康涅狄格州', coord: [-72.73, 41.62], rank: 4 },
  { name: '特拉华州', coord: [-75.5, 38.99], rank: 4 },
  { name: '罗得岛州', coord: [-71.59, 41.69], rank: 4 },
  { name: '华盛顿特区', coord: [-77.02, 38.9], rank: 4 },
]

/**
 * 展开跨 ±180° 国际日期变更线的多边形环（如俄罗斯楚科奇半岛、弗兰格尔岛、斐济），
 * 防止 geojson-vt 将 179.9° -> -180° 误连成横穿全球 360° 的极地伪环线。
 */
function unwrapRing(ring: number[][]): number[][] {
  if (ring.length === 0) return ring
  const out: number[][] = [[ring[0][0], ring[0][1]]]
  let offset = 0
  for (let i = 1; i < ring.length; i += 1) {
    let lon = ring[i][0] + offset
    const prevLon = out[i - 1][0]
    if (lon - prevLon > 180) {
      offset -= 360
      lon -= 360
    } else if (lon - prevLon < -180) {
      offset += 360
      lon += 360
    }
    out.push([lon, ring[i][1]])
  }
  return out
}

function unwrapGeometry(geom: Geometry): Geometry {
  if (geom.type === 'Polygon') {
    return { type: 'Polygon', coordinates: geom.coordinates.map(unwrapRing) }
  }
  if (geom.type === 'MultiPolygon') {
    return {
      type: 'MultiPolygon',
      coordinates: geom.coordinates.map((poly) => poly.map(unwrapRing)),
    }
  }
  return geom
}

function extractCountries(topo: WorldTopology): FeatureCollection<Geometry> {
  const fc = feature(topo, topo.objects.countries)
  const features: Feature<Geometry>[] = fc.features
    .filter((f) => String(f.id) !== '010')
    .map((f) => ({
      type: 'Feature',
      geometry: unwrapGeometry(f.geometry),
      properties: {
        id: f.id != null ? String(f.id) : '',
        name: f.properties.name,
      },
    }))
  return { type: 'FeatureCollection', features }
}

/** 同步解析 110m 全球陆地（仅 ~105 KB，保证 3D 地球首帧 0ms 即时渲染） */
export const LOCAL_COUNTRIES_110M: FeatureCollection<Geometry> = extractCountries(
  worldAtlas110 as unknown as WorldTopology,
)

/** 全球 176 国中文名点位层（本地同步载入，非洲/中东/欧洲/美洲全背面 0 延迟秒显） */
export const LOCAL_COUNTRY_LABELS: FeatureCollection<Point> =
  worldCountryLabelsJson as unknown as FeatureCollection<Point>

/** 中国 34 省 + 美国 51 州中文大行政区名称层（本地秒出，0 网络延迟） */
export const LOCAL_ADMIN_LABELS: FeatureCollection<Point> = {
  type: 'FeatureCollection',
  features: CN_US_ADMIN_LABELS.map((item) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: item.coord },
    properties: { name: item.name, rank: item.rank },
  })),
}

/** 日本 47 都道府县中文名点位层（放大进日本区域 z >= 4.4 时清晰呈现） */
export const LOCAL_JAPAN_LABELS: FeatureCollection<Point> = {
  type: 'FeatureCollection',
  features: ADMIN_CATALOG.japan.map((item) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: item.center },
    properties: {
      name: item.name,
      rank:
        item.rawKey === 'JP-01' ||
        item.rawKey === 'JP-13' ||
        item.rawKey === 'JP-26' ||
        item.rawKey === 'JP-27' ||
        item.rawKey === 'JP-47'
          ? 1
          : 2,
    },
  })),
}

/** 空占位源，后台异步载入 cn-us-borders.json 后立即注入 */
export const EMPTY_ADMIN_BORDERS: FeatureCollection<MultiLineString> = {
  type: 'FeatureCollection',
  features: [],
}

/** 空占位源，后台异步载入中/美/日 132 个一级行政区轻量高亮面 */
export const EMPTY_ADMIN_POLYGONS: FeatureCollection<Geometry> = {
  type: 'FeatureCollection',
  features: [],
}

/** 15° 球面经纬网（随 3D 地球透视弯曲旋转，赋予海洋区域清晰的球体曲率纵深感） */
export const LOCAL_GRATICULE: FeatureCollection<MultiLineString> = (() => {
  const lines: number[][][] = []
  // 经线（每 15° 一条，-75° ~ +75° 避开两极过密汇聚）
  for (let lon = -180; lon < 180; lon += 15) {
    const line: number[][] = []
    for (let lat = -75; lat <= 75; lat += 5) line.push([lon, lat])
    lines.push(line)
  }
  // 纬线（每 15° 一条）
  for (let lat = -75; lat <= 75; lat += 15) {
    const line: number[][] = []
    for (let lon = -180; lon <= 180; lon += 5) line.push([lon, lat])
    lines.push(line)
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: {},
        geometry: { type: 'MultiLineString', coordinates: lines },
      },
    ],
  }
})()

/** 高缩放时（z >= 6.5）作为 OpenFreeMap 陆地底色的全图遮罩，配合 OpenMapTiles water 层无缝雕刻河流与精细海岸线 */
export const WORLD_LAND_MASK: FeatureCollection<Polygon> = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [-180, -85],
            [180, -85],
            [180, 85],
            [-180, 85],
            [-180, -85],
          ],
        ],
      },
      properties: {},
    },
  ],
}

let countries50mPromise: Promise<FeatureCollection<Geometry>> | null = null
let adminBordersPromise: Promise<FeatureCollection<MultiLineString>> | null = null
let adminPolygonsPromise: Promise<FeatureCollection<Geometry>> | null = null

/** 后台异步加载高精度 50m 全球海岸线，加载后平滑替换 110m 球面轮廓 */
export function loadLocalCountries50m(): Promise<FeatureCollection<Geometry>> {
  countries50mPromise ??= fetchJson<WorldTopology>(worldData50Url, 'high-res coastlines').then((topo) =>
    extractCountries(topo),
  )
  return countries50mPromise
}

/** 后台异步加载中国省界（含南海十段线）、美国州界与日本都道府县界 */
export function loadAdminBorders(): Promise<FeatureCollection<MultiLineString>> {
  adminBordersPromise ??= fetchJson<FeatureCollection<MultiLineString>>(
    adminBordersUrl,
    'admin borders',
  )
  return adminBordersPromise
}

/** 后台异步加载中/美/日 132 个一级行政区轻量面（用于极克制的已去过区域微提亮） */
export function loadAdminPolygons(): Promise<FeatureCollection<Geometry>> {
  adminPolygonsPromise ??= fetchJson<FeatureCollection<Geometry>>(
    adminPolygonsUrl,
    'admin polygons',
  )
  return adminPolygonsPromise
}

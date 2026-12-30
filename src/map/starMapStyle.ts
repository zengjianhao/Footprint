import type { FeatureCollection, Point } from 'geojson'
import type { StyleSpecification } from 'maplibre-gl'
import {
  EMPTY_ADMIN_BORDERS,
  EMPTY_ADMIN_POLYGONS,
  LOCAL_ADMIN_LABELS,
  LOCAL_COUNTRIES_110M,
  LOCAL_COUNTRY_LABELS,
  LOCAL_GRATICULE,
  LOCAL_JAPAN_LABELS,
  WORLD_LAND_MASK,
} from './localGlobeData'
import { OBSIDIAN_THEME } from './themes'

const ZH_LABEL_EXPR = [
  'coalesce',
  ['get', 'name:zh-Hans'],
  ['get', 'name:zh'],
  ['get', 'name_zh'],
  ['get', 'name'],
  '',
]

/**
 * 极速纯 3D 黑曜石地球地图样式：
 * - 全缩放区间保持纯 vertical-perspective 球面投影，配合 AirTrace 立体球面光影与围绕球心缩放；
 * - zoom < 6.5：100% 本地绘制（world-atlas 陆地 + 中/美/日已去过一级行政区极克制微亮 + 其余已去过国家微亮 + 边界与中文名），
 *   0 KB 远端大瓦片下载，首屏毫秒级秒开；
 * - zoom >= 6：按需加载 OpenFreeMap 轻量细节瓦片（每张 ~70 KB），无缝过渡到高精度水系、路网与中心城区名，同时已去过微亮平滑淡出。
 */
export function buildStarMapStyle(initialPois: FeatureCollection<Point>): StyleSpecification {
  const { map: m, marker, sky, light } = OBSIDIAN_THEME

  return {
    version: 8,
    name: 'Footprint Obsidian',
    projection: {
      type: 'vertical-perspective',
    },
    light,
    sky,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      'local-countries': {
        type: 'geojson',
        data: LOCAL_COUNTRIES_110M,
      },
      'local-graticule': {
        type: 'geojson',
        data: LOCAL_GRATICULE,
      },
      'local-country-labels': {
        type: 'geojson',
        data: LOCAL_COUNTRY_LABELS,
      },
      'local-admin-polygons': {
        type: 'geojson',
        data: EMPTY_ADMIN_POLYGONS,
      },
      'local-admin-borders': {
        type: 'geojson',
        data: EMPTY_ADMIN_BORDERS,
      },
      'local-admin-labels': {
        type: 'geojson',
        data: LOCAL_ADMIN_LABELS,
      },
      'local-japan-labels': {
        type: 'geojson',
        data: LOCAL_JAPAN_LABELS,
      },
      'world-land-mask': {
        type: 'geojson',
        data: WORLD_LAND_MASK,
      },
      openmaptiles: {
        type: 'vector',
        url: 'https://tiles.openfreemap.org/planet',
      },
      pois: {
        type: 'geojson',
        data: initialPois,
      },
    },
    layers: [
      // 1. 球面海洋底色 + 15° 球面经纬网
      {
        id: 'ocean-bg',
        type: 'background',
        paint: {
          'background-color': m.water,
        },
      },
      {
        id: 'local-graticule',
        type: 'line',
        source: 'local-graticule',
        maxzoom: 5.4,
        paint: {
          'line-color': m.graticule,
          'line-width': 0.65,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 3.8, 1, 5.2, 0],
        },
      },
      // 2. 本地全球陆地底色（z = 6.2 ~ 7.0 平滑淡出，配合下方 tile-land-mask 与 water 交叉叠化消除跳变）
      {
        id: 'local-land-fill',
        type: 'fill',
        source: 'local-countries',
        maxzoom: 7.1,
        paint: {
          'fill-color': m.land,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 6.2, 1, 7.0, 0],
        },
      },
      // 3. 银白海岸线/国界 + 中/美/日 连续无断点一级行政区边界
      {
        id: 'local-land-outline',
        type: 'line',
        source: 'local-countries',
        maxzoom: 6.7,
        paint: {
          'line-color': m.coastline,
          'line-width': ['interpolate', ['linear'], ['zoom'], 1.4, 0.65, 5.5, 0.85],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 5.4, 1, 6.5, 0],
        },
      },
      {
        id: 'local-admin-borders',
        type: 'line',
        source: 'local-admin-borders',
        minzoom: 2.3,
        maxzoom: 7.2,
        filter: ['in', ['get', 'kind'], ['literal', ['admin-cn', 'admin-us']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.adminBorder,
          'line-width': ['interpolate', ['linear'], ['zoom'], 2.5, 0.65, 5.5, 0.95],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 2.3, 0, 3.0, 1, 6.4, 1, 7.1, 0],
        },
      },
      {
        id: 'local-admin-borders-jp',
        type: 'line',
        source: 'local-admin-borders',
        minzoom: 3.4,
        maxzoom: 7.2,
        filter: ['==', ['get', 'kind'], 'admin-jp'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.adminBorder,
          'line-width': ['interpolate', ['linear'], ['zoom'], 3.5, 0.55, 6.0, 0.85],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 3.4, 0, 4.2, 0.95, 6.4, 0.95, 7.1, 0],
        },
      },
      {
        id: 'local-admin-dash',
        type: 'line',
        source: 'local-admin-borders',
        minzoom: 2.3,
        maxzoom: 7.2,
        filter: ['==', ['get', 'kind'], 'dash-cn'],
        layout: { 'line-cap': 'round' },
        paint: {
          'line-color': m.adminDash,
          'line-width': ['interpolate', ['linear'], ['zoom'], 2.5, 0.85, 5.5, 1.1],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 2.3, 0, 3.0, 0.85, 6.5, 0.85, 7.1, 0],
        },
      },
      // 4. 高精度矢量陆地底板（5.8 -> 6.7 平滑淡入，紧随下方 5.6 -> 6.3 已就位的高精水系，彻底消除海岸线跳变）
      {
        id: 'tile-land-mask',
        type: 'fill',
        source: 'world-land-mask',
        minzoom: 5.8,
        paint: {
          'fill-color': m.land,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.8, 0, 6.7, 1],
        },
      },
      // 5. OpenFreeMap 轻量细节瓦片（minzoom >= 5.6 避开所有 z2~z5 大瓦片，同时给足平滑交叉淡入窗口）
      // 5a. 暗黑城市肌理：极克制的深松绿山林/公园/绿地（Apple Maps Dark 质感，零文字噪音）
      {
        id: 'landcover-wood',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landcover',
        minzoom: 7,
        filter: ['in', ['get', 'class'], ['literal', ['wood', 'grass', 'wetland']]],
        paint: {
          'fill-color': m.wood,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.3, 11, 0.78, 14, 0.88],
        },
      },
      {
        id: 'landuse-park',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        minzoom: 8,
        filter: ['in', ['get', 'class'], ['literal', ['park', 'cemetery', 'stadium', 'pitch']]],
        paint: {
          'fill-color': m.park,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.35, 11, 0.9],
        },
      },
      {
        id: 'park-natural',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'park',
        minzoom: 7.5,
        paint: {
          'fill-color': m.park,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7.5, 0.25, 11, 0.72],
        },
      },
      {
        id: 'park-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'landuse',
        minzoom: 10.5,
        filter: ['==', ['get', 'class'], 'park'],
        paint: {
          'line-color': m.parkOutline,
          'line-width': 0.75,
        },
      },
      // 5b. 机场范围与跑道轮廓（极简航空制图质感，无杂乱文字）
      {
        id: 'aeroway-area',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        minzoom: 9.5,
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
          'fill-color': m.aerowayArea,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0.4, 11.5, 0.9],
        },
      },
      {
        id: 'aeroway-runway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        minzoom: 9.5,
        filter: ['==', ['get', 'class'], 'runway'],
        layout: { 'line-cap': 'butt' },
        paint: {
          'line-color': m.aerowayLine,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9.5, 1.5, 13, 5.5],
        },
      },
      {
        id: 'aeroway-taxiway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'aeroway',
        minzoom: 11.5,
        filter: ['==', ['get', 'class'], 'taxiway'],
        paint: {
          'line-color': m.aerowayLine,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11.5, 0.7, 14, 1.8],
          'line-opacity': 0.65,
        },
      },
      // 5c. 深海蓝黑水系 + 清晰海岸/湖岸细描边
      {
        id: 'water',
        type: 'fill',
        source: 'openmaptiles',
        'source-layer': 'water',
        minzoom: 5.6,
        paint: {
          'fill-color': m.water,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5.6, 0, 6.3, 1],
        },
      },
      {
        id: 'water-outline',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'water',
        minzoom: 7.5,
        paint: {
          'line-color': m.waterOutline,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7.5, 0.5, 12, 0.9],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7.5, 0, 9, 1],
        },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        minzoom: 8,
        paint: {
          'line-color': m.waterway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8, 0.75, 12, 1.8, 15, 3.2],
        },
      },
      // 5d. 高铁与城际铁路轨道线（克制暗灰铁轨，增强城市空间骨架）
      {
        id: 'rail-base',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9,
        filter: ['in', ['get', 'class'], ['literal', ['rail', 'transit']]],
        paint: {
          'line-color': m.rail,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.65, 13, 1.35],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0.45, 11.5, 0.85],
        },
      },
      {
        id: 'rail-dash',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 11,
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': m.railDash,
          'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.7, 14, 1.2],
          'line-dasharray': [2, 6],
        },
      },
      {
        id: 'road-minor',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 12.2,
        filter: ['in', ['get', 'class'], ['literal', ['minor', 'service']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.roadMinor,
          'line-width': ['interpolate', ['linear'], ['zoom'], 12.2, 0.4, 16, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 12.2, 0.3, 14, 0.75],
        },
      },
      {
        id: 'road-secondary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 9.5,
        filter: ['in', ['get', 'class'], ['literal', ['secondary', 'tertiary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.roadSecondary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 9.5, 0.5, 14, 1.6],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 9.5, 0.55, 12, 0.9],
        },
      },
      {
        id: 'road-primary',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 7.5,
        filter: ['in', ['get', 'class'], ['literal', ['trunk', 'primary']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.roadPrimary,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7.5, 0.55, 13, 1.9],
        },
      },
      {
        id: 'road-motorway',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'transportation',
        minzoom: 6.5,
        filter: ['==', ['get', 'class'], 'motorway'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.roadMotorway,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6.5, 0.75, 12, 2.3],
        },
      },
      // 5e. 清晰分层的省界 + 区县界（让城市内各行政区范围一目了然）
      {
        id: 'boundary-province',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 6.2,
        filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.borderProvince,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6.2, 0.9, 10, 1.2],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 6.2, 0, 6.8, 1],
        },
      },
      {
        id: 'boundary-district',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 8.5,
        filter: [
          'all',
          ['>=', ['get', 'admin_level'], 5],
          ['<=', ['get', 'admin_level'], 8],
          ['!=', ['get', 'maritime'], 1],
        ],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.borderDistrict,
          'line-width': ['interpolate', ['linear'], ['zoom'], 8.5, 0.65, 12, 0.95],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 8.5, 0, 9.5, 1],
        },
      },
      {
        id: 'boundary-country',
        type: 'line',
        source: 'openmaptiles',
        'source-layer': 'boundary',
        minzoom: 6,
        filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
        paint: {
          'line-color': m.borderCountry,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 0.9, 10, 1.25],
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0, 6.5, 1],
        },
      },
      // 5b. 悬停 / 选中某省/都道府县时的柔和联动高亮（置于水系与边界之上）
      {
        id: 'local-hover-admin-fill',
        type: 'fill',
        source: 'local-admin-polygons',
        maxzoom: 9.5,
        filter: ['==', ['get', 'key'], '__none__'],
        paint: {
          'fill-color': m.hoverRegionFill,
          'fill-opacity': ['interpolate', ['linear'], ['zoom'], 7.6, 1, 9.2, 0],
        },
      },
      {
        id: 'local-hover-admin-line',
        type: 'line',
        source: 'local-admin-polygons',
        maxzoom: 9.5,
        filter: ['==', ['get', 'key'], '__none__'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': m.hoverRegionLine,
          'line-width': 1.45,
          'line-opacity': ['interpolate', ['linear'], ['zoom'], 7.6, 1, 9.2, 0],
        },
      },
      // 6. 本地中文国家名（中国/美国 z >= 3.1 让位省州；日本 z >= 4.7 让位都道府县；其余国家全全球 176 国秒显）
      {
        id: 'local-country-labels-major',
        type: 'symbol',
        source: 'local-country-labels',
        minzoom: 1.4,
        maxzoom: 3.15,
        filter: ['==', ['get', 'hasAdmin'], true],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1.5, 10.5, 3.0, 12.5],
          'text-letter-spacing': 0.16,
          'text-padding': 16,
        },
        paint: {
          'text-color': m.labelCountry,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.6,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 2.75, 1, 3.1, 0],
        },
      },
      {
        id: 'local-country-labels-jp',
        type: 'symbol',
        source: 'local-country-labels',
        minzoom: 1.5,
        maxzoom: 4.75,
        filter: ['==', ['get', 'name'], '日本'],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1.8, 10, 4.2, 12],
          'text-letter-spacing': 0.1,
          'text-padding': 10,
        },
        paint: {
          'text-color': m.labelCountry,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.5,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 4.2, 1, 4.7, 0],
        },
      },
      {
        id: 'local-country-labels',
        type: 'symbol',
        source: 'local-country-labels',
        minzoom: 1.5,
        maxzoom: 6.2,
        filter: ['all', ['!=', ['get', 'hasAdmin'], true], ['!=', ['get', 'name'], '日本']],
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 1.8, 10, 4.5, 12],
          'text-letter-spacing': 0.08,
          'text-padding': 10,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: {
          'text-color': m.labelCountry,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.5,
        },
      },
      // 7. 中国 34 省 + 美国 50 州 + 日本 47 都道府县中文大行政区名称
      {
        id: 'local-admin-labels',
        type: 'symbol',
        source: 'local-admin-labels',
        minzoom: 2.85,
        maxzoom: 7.2,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 3.0, 10, 4.5, 11, 6.5, 12.5],
          'text-letter-spacing': 0.04,
          'text-padding': 5,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: {
          'text-color': m.labelAdmin,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.6,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 2.85, 0, 3.3, 1, 6.5, 1, 7.15, 0],
        },
      },
      {
        id: 'local-japan-labels',
        type: 'symbol',
        source: 'local-japan-labels',
        minzoom: 4.4,
        maxzoom: 7.3,
        layout: {
          'text-field': ['get', 'name'],
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 4.5, 9.8, 6.5, 11.5],
          'text-letter-spacing': 0.03,
          'text-padding': 4,
          'symbol-sort-key': ['get', 'rank'],
        },
        paint: {
          'text-color': m.labelAdmin,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.5,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 4.4, 0, 4.9, 1, 6.6, 1, 7.25, 0],
        },
      },
      // 8. 放大后的江河湖海名 + 城市 / 区级大行政区中文标注（不引入杂乱街道/POI 广告）
      {
        id: 'label-water-body',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'water_name',
        minzoom: 7,
        layout: {
          'text-field': ZH_LABEL_EXPR as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 7, 10, 12, 12],
          'text-letter-spacing': 0.14,
          'text-padding': 16,
        },
        paint: {
          'text-color': m.labelWater,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.4,
        },
      },
      {
        id: 'label-waterway',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'waterway',
        minzoom: 10,
        filter: ['in', ['get', 'class'], ['literal', ['river', 'canal']]],
        layout: {
          'symbol-placement': 'line',
          'symbol-spacing': 360,
          'text-field': ZH_LABEL_EXPR as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 10, 9.5, 13, 11],
          'text-letter-spacing': 0.1,
          'text-max-angle': 30,
        },
        paint: {
          'text-color': m.labelWater,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.3,
        },
      },
      {
        id: 'label-district',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 8.6,
        maxzoom: 15.8,
        filter: [
          'all',
          ['in', ['get', 'class'], ['literal', ['borough', 'suburb', 'quarter', 'town']]],
          ['!', ['in', '镇', ZH_LABEL_EXPR as never]],
          ['!', ['in', '乡', ZH_LABEL_EXPR as never]],
          ['!', ['in', '村', ZH_LABEL_EXPR as never]],
          ['!', ['in', '街道', ZH_LABEL_EXPR as never]],
          ['!', ['in', '社区', ZH_LABEL_EXPR as never]],
          ['!', ['in', '农场', ZH_LABEL_EXPR as never]],
        ],
        layout: {
          'text-field': ZH_LABEL_EXPR as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10.5, 11.5, 12, 14, 13],
          'text-padding': 8,
          'text-letter-spacing': 0.06,
          'symbol-sort-key': [
            'match',
            ['get', 'class'],
            'borough',
            1,
            'suburb',
            2,
            'quarter',
            3,
            4,
          ],
        },
        paint: {
          'text-color': m.labelDistrict,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'label-city-minor',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 8.4,
        maxzoom: 14.2,
        filter: ['all', ['==', ['get', 'class'], 'city'], ['>', ['coalesce', ['get', 'rank'], 10], 8]],
        layout: {
          'text-field': ZH_LABEL_EXPR as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 8.5, 10.5, 11.5, 12],
          'text-padding': 8,
          'text-letter-spacing': 0.06,
          'symbol-sort-key': ['coalesce', ['get', 'rank'], 12],
        },
        paint: {
          'text-color': m.labelDistrict,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.6,
        },
      },
      {
        id: 'label-city',
        type: 'symbol',
        source: 'openmaptiles',
        'source-layer': 'place',
        minzoom: 6.2,
        maxzoom: 13.0,
        filter: ['all', ['==', ['get', 'class'], 'city'], ['<=', ['coalesce', ['get', 'rank'], 10], 8]],
        layout: {
          'text-field': ZH_LABEL_EXPR as never,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 6.2, 11, 9.5, 13, 12, 14],
          'text-padding': 10,
          'text-letter-spacing': 0.06,
          'symbol-sort-key': ['coalesce', ['get', 'rank'], 8],
        },
        paint: {
          'text-color': m.labelCity,
          'text-halo-color': m.labelHalo,
          'text-halo-width': 1.7,
          'text-opacity': ['interpolate', ['linear'], ['zoom'], 11.6, 1, 12.9, 0],
        },
      },
      // 9. 全部已定位足迹纯平白点（全程锐利可见，无光晕无聚合，悬停/点击查看详情）
      {
        id: 'poi-dots',
        type: 'circle',
        source: 'pois',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 2.3, 6, 3.2, 10, 4.4, 14, 5.8],
          'circle-color': marker.fill,
          'circle-stroke-width': [
            'interpolate',
            ['linear'],
            ['zoom'],
            2,
            0.55,
            8,
            marker.strokeWidth,
            14,
            marker.strokeWidth + 0.4,
          ],
          'circle-stroke-color': marker.stroke,
          'circle-opacity': 0.96,
        },
      },
      {
        id: 'poi-selected-halo',
        type: 'circle',
        source: 'pois',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': 15,
          'circle-color': marker.selectedHalo,
        },
      },
      {
        id: 'poi-selected-ring',
        type: 'circle',
        source: 'pois',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': 10,
          'circle-color': 'rgba(0, 0, 0, 0)',
          'circle-stroke-width': 1.3,
          'circle-stroke-color': marker.selectedRing,
          'circle-stroke-opacity': 0.92,
        },
      },
      {
        id: 'poi-selected-dot',
        type: 'circle',
        source: 'pois',
        filter: ['==', ['get', 'id'], ''],
        paint: {
          'circle-radius': 5.2,
          'circle-color': marker.selectedFill,
          'circle-stroke-width': 1.9,
          'circle-stroke-color': marker.selectedCoreStroke,
        },
      },
    ],
  }
}

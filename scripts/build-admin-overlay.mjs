#!/usr/bin/env node
/**
 * 预构建 3D 黑曜石地球所需的全部轻量本地地理静态资源：
 * 1. src/data/admin/cn-us-borders.json      — 中国 34 省界(含南海十段线) + 美国 50 州界 + 日本 47 都道府县界
 * 2. src/data/admin/admin-polygons.json     — 中/美/日 132 个一级行政区轻量面几何（用于地图微亮去过的省/州/都道府县）
 * 3. src/data/admin/admin-catalog.json      — 中(34)/美(50)/日(47) 收集目录（含简称、中心与包围盒，供左侧 Passport 面板使用）
 * 4. src/data/admin/world-country-labels.json — 全球 176 国中文名与视觉中心点
 */
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { geoArea, geoBounds, geoCentroid } from 'd3-geo'
import countries from 'i18n-iso-countries'
import { feature, merge, mesh } from 'topojson-client'

const require = createRequire(import.meta.url)
countries.registerLocale(require('i18n-iso-countries/langs/zh.json'))

const ROOT = path.resolve(import.meta.dirname, '..')
const CN_PATH = path.join(ROOT, 'src/data/china/china-cities.json')
const US_PATH = path.join(ROOT, 'src/data/us/us-states.json')
const JP_PATH = path.join(ROOT, 'src/data/japan/japan-prefectures.json')
const WORLD_110_PATH = path.join(ROOT, 'node_modules/world-atlas/countries-110m.json')

const OUT_BORDERS_PATH = path.join(ROOT, 'src/data/admin/cn-us-borders.json')
const OUT_POLYGONS_PATH = path.join(ROOT, 'src/data/admin/admin-polygons.json')
const OUT_CATALOG_PATH = path.join(ROOT, 'src/data/admin/admin-catalog.json')
const OUT_LABELS_PATH = path.join(ROOT, 'src/data/admin/world-country-labels.json')

function simplifyDp(pts, eps) {
  if (pts.length <= 2) return pts
  let maxDist = 0
  let splitIdx = 0
  const [x1, y1] = pts[0]
  const [x2, y2] = pts[pts.length - 1]
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy

  for (let i = 1; i < pts.length - 1; i += 1) {
    const [x, y] = pts[i]
    let d
    if (lenSq === 0) {
      d = Math.hypot(x - x1, y - y1)
    } else {
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lenSq))
      d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
    }
    if (d > maxDist) {
      maxDist = d
      splitIdx = i
    }
  }

  if (maxDist > eps) {
    const left = simplifyDp(pts.slice(0, splitIdx + 1), eps)
    const right = simplifyDp(pts.slice(splitIdx), eps)
    return left.slice(0, -1).concat(right)
  }
  return [pts[0], pts[pts.length - 1]]
}

function unwrapLine(line) {
  if (line.length === 0) return line
  const out = [[line[0][0], line[0][1]]]
  let offset = 0
  for (let i = 1; i < line.length; i += 1) {
    let lon = line[i][0] + offset
    const prevLon = out[i - 1][0]
    if (lon - prevLon > 180) {
      offset -= 360
      lon -= 360
    } else if (lon - prevLon < -180) {
      offset += 360
      lon += 360
    }
    out.push([lon, line[i][1]])
  }
  return out
}

function roundPt([x, y]) {
  return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]
}

function roundLine(line) {
  return line.map(roundPt)
}

function simplifyRing(ring, eps) {
  const unwrapped = unwrapLine(ring)
  const simplified = roundLine(simplifyDp(unwrapped, eps))
  if (simplified.length < 4) return null
  // 确保闭合
  const first = simplified[0]
  const last = simplified[simplified.length - 1]
  if (first[0] !== last[0] || first[1] !== last[1]) simplified.push([first[0], first[1]])
  return simplified.length >= 4 ? simplified : null
}

function simplifyPolygonGeom(geom, eps, minAreaSterad = 1e-6) {
  const rawPolys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates
  const kept = []
  let largestPoly = null
  let largestArea = -1

  for (const poly of rawPolys) {
    const a = geoArea({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: poly } })
    if (a > largestArea) {
      largestArea = a
      largestPoly = poly
    }
    if (a < minAreaSterad) continue
    const outer = simplifyRing(poly[0], eps)
    if (!outer) continue
    const rings = [outer]
    for (let h = 1; h < poly.length; h += 1) {
      const hole = simplifyRing(poly[h], eps)
      if (hole) rings.push(hole)
    }
    kept.push(rings)
  }

  if (kept.length === 0 && largestPoly) {
    const outer = simplifyRing(largestPoly[0], eps * 0.4) ?? roundLine(unwrapLine(largestPoly[0]))
    if (outer.length >= 4) kept.push([outer])
  }

  if (kept.length === 0) return null
  if (kept.length === 1) return { type: 'Polygon', coordinates: kept[0] }
  return { type: 'MultiPolygon', coordinates: kept }
}

function largestPolygonCenterAndBounds(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates
  let best = polys[0]
  let bestArea = -1
  for (const poly of polys) {
    const a = geoArea({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: poly } })
    if (a > bestArea) {
      bestArea = a
      best = poly
    }
  }
  const sub = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: best } }
  const [lng, lat] = geoCentroid(sub)
  const [[minLng, minLat], [maxLng, maxLat]] = geoBounds(sub)
  return {
    center: [Math.round(lng * 100) / 100, Math.round(lat * 100) / 100],
    bounds: [
      Math.round(minLng * 100) / 100,
      Math.round(minLat * 100) / 100,
      Math.round(maxLng * 100) / 100,
      Math.round(maxLat * 100) / 100,
    ],
  }
}

function densifyRing(ring, maxStep) {
  const out = []
  for (let i = 0; i < ring.length - 1; i += 1) {
    const [x1, y1] = ring[i]
    const [x2, y2] = ring[i + 1]
    out.push([x1, y1])
    const dist = Math.hypot(x2 - x1, y2 - y1)
    if (dist > maxStep) {
      const steps = Math.ceil(dist / maxStep)
      for (let s = 1; s < steps; s += 1) {
        const t = s / steps
        out.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t])
      }
    }
  }
  if (ring.length > 0) out.push(ring[ring.length - 1])
  return out
}

function extractContinuousChinaBorders(cnTopo, byProv) {
  const CELL = 0.08
  const MATCH_DIST_SQ = 0.055 * 0.055
  const grid = new Map()
  const provRings = []

  const cellKey = (cx, cy) => `${cx},${cy}`
  const addPoint = (x, y, prov) => {
    const key = cellKey(Math.floor(x / CELL), Math.floor(y / CELL))
    let bucket = grid.get(key)
    if (!bucket) {
      bucket = []
      grid.set(key, bucket)
    }
    bucket.push([x, y, prov])
  }

  for (const [prov, info] of byProv) {
    const polys = info.merged.type === 'Polygon' ? [info.merged.coordinates] : info.merged.coordinates
    for (const poly of polys) {
      for (const rawRing of poly) {
        if (rawRing.length < 4) continue
        const ring = densifyRing(rawRing, 0.03)
        provRings.push({ prov, ring })
        for (let i = 0; i < ring.length - 1; i += 1) {
          addPoint(ring[i][0], ring[i][1], prov)
        }
      }
    }
  }

  const findNearestNeighborProv = (x, y, selfProv) => {
    const cx = Math.floor(x / CELL)
    const cy = Math.floor(y / CELL)
    let bestProv = null
    let bestD2 = MATCH_DIST_SQ
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const bucket = grid.get(cellKey(cx + dx, cy + dy))
        if (!bucket) continue
        for (let k = 0; k < bucket.length; k += 1) {
          const entry = bucket[k]
          if (entry[2] === selfProv) continue
          const d2 = (entry[0] - x) ** 2 + (entry[1] - y) ** 2
          if (d2 < bestD2) {
            bestD2 = d2
            bestProv = entry[2]
          }
        }
      }
    }
    return bestProv
  }

  const rawBorderLines = []
  for (const { prov, ring } of provRings) {
    let current = []
    for (let i = 0; i < ring.length - 1; i += 1) {
      const p1 = ring[i]
      const p2 = ring[i + 1]
      const neighbor = findNearestNeighborProv((p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5, prov)
      if (neighbor && prov < neighbor) {
        if (current.length === 0) current.push(p1)
        current.push(p2)
      } else if (current.length >= 2) {
        rawBorderLines.push(current)
        current = []
      } else {
        current = []
      }
    }
    if (current.length >= 2) rawBorderLines.push(current)
  }

  return rawBorderLines
    .map((line) => roundLine(simplifyDp(line, 0.015)))
    .filter((line) => line.length >= 2)
}

// ==================== 1. 中国 34 省 ====================
const cnTopo = JSON.parse(fs.readFileSync(CN_PATH, 'utf8'))
const cnByProv = new Map()
for (const g of cnTopo.objects.cities.geometries) {
  const prov = g.properties?.province
  if (!prov) continue
  if (!cnByProv.has(prov)) {
    cnByProv.set(prov, { name: g.properties.provinceName, geoms: [], merged: null })
  }
  cnByProv.get(prov).geoms.push(g)
}
for (const info of cnByProv.values()) {
  info.merged = merge(cnTopo, info.geoms)
}

const cnLines = extractContinuousChinaBorders(cnTopo, cnByProv)

const dashFc = feature(cnTopo, cnTopo.objects.dashLine)
const dashLines = []
for (const feat of dashFc.features) {
  const polys =
    feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates
  for (const poly of polys) {
    const ring = poly[0]
    let bestDist = -1
    let pA = ring[0]
    let pB = ring[0]
    for (let i = 0; i < ring.length; i += 1) {
      for (let j = i + 1; j < ring.length; j += 1) {
        const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1])
        if (d > bestDist) {
          bestDist = d
          pA = ring[i]
          pB = ring[j]
        }
      }
    }
    if (bestDist > 0.05) dashLines.push(roundLine([pA, pB]))
  }
}

// ==================== 2. 美国 50 州 (+ DC) ====================
const usTopo = JSON.parse(fs.readFileSync(US_PATH, 'utf8'))
const usFc = feature(usTopo, usTopo.objects.states)
const usMesh = mesh(usTopo, usTopo.objects.states, (a, b) => a !== b)
const usLines = usMesh.coordinates
  .map((line) => roundLine(simplifyDp(unwrapLine(line), 0.015)))
  .filter((line) => line.length >= 2)

// ==================== 3. 日本 47 都道府县 ====================
const jpTopo = JSON.parse(fs.readFileSync(JP_PATH, 'utf8'))
const jpFc = feature(jpTopo, jpTopo.objects.prefectures)
const jpMesh = mesh(jpTopo, jpTopo.objects.prefectures, (a, b) => a !== b)
const jpLines = jpMesh.coordinates
  .map((line) => roundLine(simplifyDp(line, 0.01)))
  .filter((line) => line.length >= 2)

// 写边界文件
const bordersResult = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: { kind: 'admin-cn' }, geometry: { type: 'MultiLineString', coordinates: cnLines } },
    { type: 'Feature', properties: { kind: 'admin-us' }, geometry: { type: 'MultiLineString', coordinates: usLines } },
    { type: 'Feature', properties: { kind: 'admin-jp' }, geometry: { type: 'MultiLineString', coordinates: jpLines } },
    { type: 'Feature', properties: { kind: 'dash-cn' }, geometry: { type: 'MultiLineString', coordinates: dashLines } },
  ],
}
fs.mkdirSync(path.dirname(OUT_BORDERS_PATH), { recursive: true })
const bordersJson = JSON.stringify(bordersResult)
fs.writeFileSync(OUT_BORDERS_PATH, bordersJson)

// ==================== 4. 中/美/日一级行政区轻量高亮面 + 完整收集目录 ====================
const shortChinaName = (name) =>
  name
    .replace(/维吾尔自治区|回族自治区|壮族自治区|自治区|特别行政区|省|市/g, '')
    .trim()

const shortUsName = (name) =>
  name
    .replace('加利福尼亚州', '加州')
    .replace('得克萨斯州', '得州')
    .replace('华盛顿哥伦比亚特区', '华盛顿特区')
    .replace(/州$/, '')

const shortJapanName = (name) =>
  name === '北海道' ? '北海道' : name.replace(/[都道府県县]$/, '')

const polygonFeatures = []
const chinaCatalog = []
const usCatalog = []
const japanCatalog = []

for (const [code, info] of [...cnByProv.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const key = `CN-${code}`
  const simp = simplifyPolygonGeom(info.merged, 0.028, 3e-6)
  if (simp) {
    polygonFeatures.push({
      type: 'Feature',
      properties: { key, country: 'china', name: info.name },
      geometry: simp,
    })
  }
  const { center, bounds } = largestPolygonCenterAndBounds(info.merged)
  chinaCatalog.push({
    key,
    rawKey: code,
    name: info.name,
    shortName: shortChinaName(info.name),
    center,
    bounds,
  })
}

for (const feat of [...usFc.features].sort((a, b) => a.properties.code.localeCompare(b.properties.code))) {
  const p = feat.properties
  const simp = simplifyPolygonGeom(feat.geometry, 0.03, 5e-6)
  if (simp) {
    polygonFeatures.push({
      type: 'Feature',
      properties: { key: p.code, country: 'us', name: p.name },
      geometry: simp,
    })
  }
  // 50 州收集池（华盛顿特区可地图高亮，但不占 50 州分母）
  if (p.code === 'US-DC') continue
  const { center, bounds } = largestPolygonCenterAndBounds(feat.geometry)
  usCatalog.push({
    key: p.code,
    rawKey: p.code,
    abbr: p.abbr,
    name: p.name,
    shortName: shortUsName(p.name),
    center,
    bounds,
  })
}

for (const feat of [...jpFc.features].sort((a, b) => a.properties.code.localeCompare(b.properties.code))) {
  const p = feat.properties
  const simp = simplifyPolygonGeom(feat.geometry, 0.015, 1.5e-6)
  if (simp) {
    polygonFeatures.push({
      type: 'Feature',
      properties: { key: p.code, country: 'japan', name: p.name },
      geometry: simp,
    })
  }
  const { center, bounds } = largestPolygonCenterAndBounds(feat.geometry)
  japanCatalog.push({
    key: p.code,
    rawKey: p.code,
    name: p.name,
    shortName: shortJapanName(p.name),
    region: p.region,
    center,
    bounds,
  })
}

const polygonsJson = JSON.stringify({ type: 'FeatureCollection', features: polygonFeatures })
fs.writeFileSync(OUT_POLYGONS_PATH, polygonsJson)

const catalogJson = JSON.stringify({
  china: chinaCatalog,
  us: usCatalog,
  japan: japanCatalog,
})
fs.writeFileSync(OUT_CATALOG_PATH, catalogJson)

// ==================== 5. 全球 176 国中文标签 ====================
const SKIP_COUNTRY_IDS = new Set(['010', '158', '260', '344', '446'])
const NAME_OVERRIDES = { '732': '西撒哈拉', '360': '印度尼西亚', '496': '蒙古' }
const COORD_OVERRIDES = {
  '156': [104.2, 35.6],
  '840': [-98.5, 39.5],
  '643': [96.0, 62.0],
  '124': [-106.0, 56.5],
  '250': [2.4, 46.6],
  '578': [9.2, 61.5],
  '752': [15.5, 62.5],
  '152': [-71.2, -35.5],
  '704': [108.2, 14.5],
  '458': [102.2, 4.2],
  '360': [114.5, -2.5],
  '392': [138.2, 36.4],
  '036': [134.5, -25.2],
  '554': [172.5, -41.5],
  '826': [-2.0, 54.5],
  '380': [12.6, 42.8],
  '300': [22.2, 39.2],
  '032': [-64.5, -35.0],
  '076': [-52.0, -10.5],
  '710': [24.5, -29.0],
  '356': [79.0, 22.0],
  '682': [44.5, 24.2],
  '410': [127.8, 36.2],
  '408': [127.2, 40.0],
}
const PRIORITY_IDS = new Set([
  '156', '840', '643', '124', '076', '036', '356', '032', '398', '012',
  '682', '818', '710', '566', '231', '180', '729', '434', '504', '364',
  '792', '484', '392', '410', '764', '360', '250', '276', '826', '724',
  '380', '804', '616', '170', '604', '152',
])

const worldTopo = JSON.parse(fs.readFileSync(WORLD_110_PATH, 'utf8'))
const worldFc = feature(worldTopo, worldTopo.objects.countries)
const worldLabelFeatures = []

for (const feat of worldFc.features) {
  const id = feat.id != null ? String(feat.id) : ''
  if (!id || SKIP_COUNTRY_IDS.has(id)) continue
  const name = NAME_OVERRIDES[id] ?? countries.getName(id, 'zh')
  if (!name || !/[\u4e00-\u9fff]/.test(name)) continue

  let coord = COORD_OVERRIDES[id]
  if (!coord) {
    const { center } = largestPolygonCenterAndBounds(feat.geometry)
    coord = center
  }

  const area = geoArea(feat) * 1e4
  const rank = PRIORITY_IDS.has(id) || area >= 45 ? 1 : area >= 15 ? 2 : area >= 4 ? 3 : 4
  const hasAdmin = id === '156' || id === '840'

  worldLabelFeatures.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: coord },
    properties: { name, rank, hasAdmin },
  })
}

for (const item of [
  { name: '新加坡', coord: [103.82, 1.35], rank: 3 },
  { name: '马尔代夫', coord: [73.22, 3.2], rank: 3 },
  { name: '毛里求斯', coord: [57.55, -20.28], rank: 4 },
  { name: '巴林', coord: [50.55, 26.07], rank: 4 },
  { name: '马耳他', coord: [14.43, 35.9], rank: 4 },
]) {
  worldLabelFeatures.push({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: item.coord },
    properties: { name: item.name, rank: item.rank, hasAdmin: false },
  })
}

const labelsJson = JSON.stringify({ type: 'FeatureCollection', features: worldLabelFeatures })
fs.writeFileSync(OUT_LABELS_PATH, labelsJson)

console.log(
  `Generated:\n` +
    `  - ${path.relative(ROOT, OUT_BORDERS_PATH)} (${(bordersJson.length / 1024).toFixed(1)} KB): CN ${cnLines.length}, US ${usLines.length}, JP ${jpLines.length}\n` +
    `  - ${path.relative(ROOT, OUT_POLYGONS_PATH)} (${(polygonsJson.length / 1024).toFixed(1)} KB): ${polygonFeatures.length} admin-1 polygons\n` +
    `  - ${path.relative(ROOT, OUT_CATALOG_PATH)} (${(catalogJson.length / 1024).toFixed(1)} KB): CN ${chinaCatalog.length} / US ${usCatalog.length} / JP ${japanCatalog.length}\n` +
    `  - ${path.relative(ROOT, OUT_LABELS_PATH)} (${(labelsJson.length / 1024).toFixed(1)} KB): ${worldLabelFeatures.length} country labels`,
)

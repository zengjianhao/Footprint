/**
 * Notion 足迹只读同步流水线（零第三方地图 API 依赖）
 *
 * 流程：
 * 1. 只读拉取 Notion `Map`（城市）与 `POI`（具体地点）两张表；
 * 2. 直接读取 Notion `POI` 表 `坐标` 列中的标准 WGS-84 经纬度（由 AI 或人工维护）：
 *    - 有合法坐标 → 输出到 `pois` 并在地图上展示；
 *    - 尚无坐标 → 归入 `unlocated`（不在地图渲染，也不写回或猜测）；
 * 3. 过滤掉没有已定位 POI 的城市（如尚未出行、POI 数量为 0 的计划城市），不在前端展示或点亮国家；
 * 4. 利用本地高精度 TopoJSON 边界数据（世界/中国市/日本都道府县/美国州），
 *    自动由已定位 POI 推导出所有应点亮的行政区划与计数；
 * 5. 输出纯静态文件 `public/data/footprints.json` 供 GitHub Pages 前端零后端渲染。
 *
 * 用法：
 *   npm run sync
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { parseCoordText } from './lib/coords.mjs'
import { createRegionMatcher, normalizeCityRawName, normalizeCountryRawName } from './lib/regions.mjs'

const ROOT = resolve(import.meta.dirname, '..')
const OUTPUT_PATH = resolve(ROOT, 'public/data/footprints.json')
const NOTION_API_VERSION = '2022-06-28'

const DEFAULT_MAP_DB_ID = '1da0dd9c85d78082a7d0ee285b8ab0c1'
const DEFAULT_POI_DB_ID = '3330dd9c85d78023adcaf4f32bb2bbc5'

/** 加载 .env.local 与 .env（不覆盖已存在的环境变量，CI Secrets 优先） */
function loadLocalEnv() {
  for (const filename of ['.env.local', '.env']) {
    const abs = resolve(ROOT, filename)
    if (!existsSync(abs)) continue
    const lines = readFileSync(abs, 'utf8').split(/\r?\n/)
    for (const rawLine of lines) {
      const line = rawLine.trim()
      if (!line || line.startsWith('#')) continue
      const eq = line.indexOf('=')
      if (eq <= 0) continue
      const key = line.slice(0, eq).trim()
      let val = line.slice(eq + 1).trim()
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1)
      }
      if (!process.env[key] && val) process.env[key] = val
    }
  }
}

function normalizeUuid(raw) {
  const hex = String(raw || '').replace(/[^0-9a-fA-F]/g, '')
  if (hex.length !== 32) return String(raw || '').trim()
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

function readTitle(prop) {
  if (!prop || prop.type !== 'title') return ''
  return (prop.title || [])
    .map((t) => t.plain_text || '')
    .join('')
    .trim()
}

function readRichText(prop) {
  if (!prop) return ''
  if (prop.type === 'rich_text') {
    return (prop.rich_text || [])
      .map((t) => t.plain_text || '')
      .join('')
      .trim()
  }
  if (prop.type === 'url') return String(prop.url || '').trim()
  if (prop.type === 'title') return readTitle(prop)
  return ''
}

function readSelect(prop) {
  if (!prop || prop.type !== 'select' || !prop.select) return ''
  return String(prop.select.name || '').trim()
}

function readMultiSelect(prop) {
  if (!prop || prop.type !== 'multi_select') return []
  return (prop.multi_select || []).map((o) => String(o.name || '').trim()).filter(Boolean)
}

function readRelationIds(prop) {
  if (!prop || prop.type !== 'relation') return []
  return (prop.relation || []).map((r) => normalizeUuid(r.id)).filter(Boolean)
}

async function notionRequest(token, path, options = {}) {
  let lastError
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const resp = await fetch(`https://api.notion.com/v1${path}`, {
        ...options,
        headers: {
          Authorization: `Bearer ${token}`,
          'Notion-Version': NOTION_API_VERSION,
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        signal: AbortSignal.timeout(25_000),
      })
      if (resp.status === 429 || resp.status >= 500) {
        const retryAfter = Number(resp.headers.get('retry-after') || 0)
        const waitMs = retryAfter > 0 ? retryAfter * 1000 : 1200 * (attempt + 1)
        await sleep(waitMs)
        lastError = new Error(`Notion API ${path} HTTP ${resp.status}`)
        continue
      }
      if (!resp.ok) {
        const text = await resp.text().catch(() => '')
        throw new Error(`Notion API ${path} failed (${resp.status}): ${text.slice(0, 300)}`)
      }
      return resp.json()
    } catch (err) {
      lastError = err
      if (attempt < 3) await sleep(1200 * (attempt + 1))
    }
  }
  throw lastError
}

async function queryAllDatabasePages(token, databaseId) {
  const id = normalizeUuid(databaseId)
  const pages = []
  let cursor = undefined
  let hasMore = true

  while (hasMore) {
    const body = { page_size: 100 }
    if (cursor) body.start_cursor = cursor
    const data = await notionRequest(token, `/databases/${id}/query`, {
      method: 'POST',
      body: JSON.stringify(body),
    })
    for (const page of data.results || []) {
      if (page && !page.archived && !page.in_trash) pages.push(page)
    }
    hasMore = Boolean(data.has_more && data.next_cursor)
    cursor = data.next_cursor
  }
  // 按 page ID 排序保证每次输出顺序严格确定，便于 CI 比对数据是否有变化
  pages.sort((a, b) => normalizeUuid(a.id).localeCompare(normalizeUuid(b.id)))
  return pages
}

function computeBounds(points) {
  if (points.length === 0) return null
  let minLng = Infinity
  let minLat = Infinity
  let maxLng = -Infinity
  let maxLat = -Infinity
  for (const [lng, lat] of points) {
    if (lng < minLng) minLng = lng
    if (lng > maxLng) maxLng = lng
    if (lat < minLat) minLat = lat
    if (lat > maxLat) maxLat = lat
  }
  return [
    Number(minLng.toFixed(5)),
    Number(minLat.toFixed(5)),
    Number(maxLng.toFixed(5)),
    Number(maxLat.toFixed(5)),
  ]
}

function sortRecord(obj) {
  return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => a.localeCompare(b)))
}

async function main() {
  loadLocalEnv()

  const notionToken = (process.env.NOTION_TOKEN || '').trim()
  const mapDbId = (process.env.NOTION_MAP_DATABASE_ID || DEFAULT_MAP_DB_ID).trim()
  const poiDbId = (process.env.NOTION_POI_DATABASE_ID || DEFAULT_POI_DB_ID).trim()

  if (!notionToken) {
    console.error('❌ 缺少 NOTION_TOKEN，请在 .env.local 或 GitHub Secrets 中配置。')
    process.exit(1)
  }

  console.log('1/4 加载行政区划边界索引...')
  const matcher = createRegionMatcher()

  console.log('2/4 拉取 Notion Map 与 POI 数据库...')
  const [mapPages, poiPages] = await Promise.all([
    queryAllDatabasePages(notionToken, mapDbId),
    queryAllDatabasePages(notionToken, poiDbId),
  ])
  console.log(`    已获取 ${mapPages.length} 个城市、${poiPages.length} 条 POI`)

  // 构建城市字典（剥离国家名中的国旗 Emoji 前缀）
  const cityById = new Map()
  for (const page of mapPages) {
    const props = page.properties || {}
    const id = normalizeUuid(page.id)
    const rawName = readTitle(props['名称'])
    if (!rawName) continue
    const countries = readMultiSelect(props['国家']).map(normalizeCountryRawName).filter(Boolean)
    const country = countries[0] || ''
    const matchInfo = matcher.matchMapRow(rawName, country)
    cityById.set(id, {
      id,
      name: normalizeCityRawName(rawName),
      rawName,
      country,
      countries,
      notionUrl: page.url,
      matchInfo,
      poiCoords: [],
      poisTotal: 0,
      poisLocated: 0,
    })
  }

  console.log('3/4 解析 Notion 坐标...')
  const pois = []
  const unlocated = []

  for (const page of poiPages) {
    const props = page.properties || {}
    const id = normalizeUuid(page.id)
    const name = readTitle(props['名称'])
    if (!name) continue

    const mapIds = readRelationIds(props['Map'])
    const city = mapIds.map((mid) => cityById.get(mid)).find(Boolean) ?? null
    const cityName = city?.name ?? ''
    const country = city?.country ?? ''

    if (city) city.poisTotal += 1

    const coord = parseCoordText(readRichText(props['坐标']))
    if (!coord) {
      unlocated.push({ id, name, cityId: city?.id ?? null, cityName, country, notionUrl: page.url })
      continue
    }

    const existingStatus = readSelect(props['定位状态'])
    const status = existingStatus === '手动锁定' ? '手动锁定' : '已定位'

    const regions = matcher.matchPoint(coord.lng, coord.lat)
    // 以 Notion 中用户归属的城市为准；仅当未关联城市或城市未解析出行政区时，才用坐标落点兜底
    const countryKey = city?.matchInfo.countryKey ?? regions.countryKey ?? null
    const chinaAdcode = city?.matchInfo.chinaAdcode ?? regions.chinaAdcode ?? null
    const chinaProvince =
      city?.matchInfo.chinaProvince ??
      (chinaAdcode ? matcher.chinaByAdcode.get(chinaAdcode)?.province : null) ??
      null
    const japanCode = city?.matchInfo.japanCode ?? regions.japanCode ?? null
    const usCode = city?.matchInfo.usCode ?? regions.usCode ?? null

    if (city) {
      city.poisLocated += 1
      city.poiCoords.push([coord.lng, coord.lat])
    }

    pois.push({
      id,
      name,
      cityId: city?.id ?? null,
      cityName,
      country,
      lat: Number(coord.lat.toFixed(6)),
      lng: Number(coord.lng.toFixed(6)),
      status,
      countryKey,
      chinaAdcode,
      chinaProvince,
      japanCode,
      usCode,
      notionUrl: page.url,
    })
  }

  console.log('4/4 汇总有 POI 的城市与行政区划并生成静态数据...')
  const visitedCountries = new Set()
  const visitedChina = new Set()
  const visitedChinaProvinces = new Set()
  const visitedJapan = new Set()
  const visitedUs = new Set()

  const poiCountByCountry = {}
  const poiCountByChina = {}
  const poiCountByChinaProvince = {}
  const poiCountByJapan = {}
  const poiCountByUs = {}

  const bump = (map, key) => {
    if (!key) return
    map[key] = (map[key] || 0) + 1
  }

  // 1) 由所有已定位的 POI 坐标自动点亮所在行政区
  for (const poi of pois) {
    if (poi.countryKey) {
      visitedCountries.add(poi.countryKey)
      bump(poiCountByCountry, poi.countryKey)
    }
    if (poi.chinaAdcode) {
      visitedChina.add(poi.chinaAdcode)
      bump(poiCountByChina, poi.chinaAdcode)
    }
    if (poi.chinaProvince) {
      visitedChinaProvinces.add(poi.chinaProvince)
      bump(poiCountByChinaProvince, poi.chinaProvince)
    }
    if (poi.japanCode) {
      visitedJapan.add(poi.japanCode)
      bump(poiCountByJapan, poi.japanCode)
    }
    if (poi.usCode) {
      visitedUs.add(poi.usCode)
      bump(poiCountByUs, poi.usCode)
    }
  }

  // 2) 仅保留已有定位 POI 的城市（没有 POI 的计划/空城市不在前端展示，也不点亮国家）
  const cities = []
  let skippedEmptyCities = 0
  for (const city of cityById.values()) {
    if (city.poisLocated <= 0) {
      skippedEmptyCities += 1
      continue
    }

    const m = city.matchInfo
    if (m.countryKey) visitedCountries.add(m.countryKey)
    if (m.chinaAdcode) visitedChina.add(m.chinaAdcode)
    if (m.chinaProvince) visitedChinaProvinces.add(m.chinaProvince)
    if (m.japanCode) visitedJapan.add(m.japanCode)
    if (m.usCode) visitedUs.add(m.usCode)

    const bounds = computeBounds(city.poiCoords)
    const center = bounds
      ? [
          Number(((bounds[0] + bounds[2]) / 2).toFixed(5)),
          Number(((bounds[1] + bounds[3]) / 2).toFixed(5)),
        ]
      : m.fallbackCenter
        ? [Number(m.fallbackCenter[0].toFixed(5)), Number(m.fallbackCenter[1].toFixed(5))]
        : null

    const countryAlpha2 =
      m.countryMeta?.alpha2?.toUpperCase() ||
      (m.countryKey ? matcher.alpha2ForNumeric(m.countryKey) : '')

    cities.push({
      id: city.id,
      name: city.name,
      country: city.country,
      countryAlpha2: countryAlpha2 === 'HK' || countryAlpha2 === 'MO' || countryAlpha2 === 'TW' ? 'CN' : countryAlpha2,
      countryKey: m.countryKey,
      chinaAdcode: m.chinaAdcode,
      chinaProvince: m.chinaProvince,
      japanCode: m.japanCode,
      usCode: m.usCode,
      poisTotal: city.poisTotal,
      poisLocated: city.poisLocated,
      center,
      bounds,
      notionUrl: city.notionUrl,
    })
  }

  // 城市排序：按已定位 POI 数量降序，再按中文名排序
  cities.sort(
    (a, b) =>
      b.poisLocated - a.poisLocated ||
      b.poisTotal - a.poisTotal ||
      a.name.localeCompare(b.name, 'zh-Hans-CN'),
  )

  // 汇总国家列表（按足迹数降序；港澳台与大陆合并为 CN「中国」以对齐 Passport 国旗口径）
  const countryBucket = new Map()
  const canonicalCountryKey = (key) => (key === '344' || key === '446' || key === '158' ? '156' : key)
  for (const key of visitedCountries) {
    const canon = canonicalCountryKey(key)
    const alpha2 = matcher.alpha2ForNumeric(canon)
    const name = matcher.zhNameForNumeric(canon)
    const prev = countryBucket.get(canon) ?? { key: canon, alpha2, name, poiCount: 0, cityCount: 0 }
    prev.poiCount += poiCountByCountry[key] || 0
    countryBucket.set(canon, prev)
  }
  for (const city of cities) {
    if (!city.countryKey) continue
    const canon = canonicalCountryKey(city.countryKey)
    const entry = countryBucket.get(canon)
    if (entry) entry.cityCount += 1
  }
  const countriesMeta = [...countryBucket.values()].sort(
    (a, b) => b.poiCount - a.poiCount || b.cityCount - a.cityCount || a.name.localeCompare(b.name, 'zh-Hans-CN'),
  )

  const dataset = {
    generatedAt: new Date().toISOString(),
    stats: {
      countries: countriesMeta.length,
      cities: cities.length,
      poisTotal: pois.length + unlocated.length,
      poisLocated: pois.length,
      poisPending: unlocated.length,
      chinaProvinces: visitedChinaProvinces.size,
      usStates: visitedUs.size,
      japanPrefectures: visitedJapan.size,
    },
    visited: {
      countries: [...visitedCountries].sort(),
      countriesMeta,
      provinces: {
        china: [...visitedChinaProvinces].sort(),
        us: [...visitedUs].sort(),
        japan: [...visitedJapan].sort(),
      },
      poiCountByProvince: {
        china: sortRecord(poiCountByChinaProvince),
        us: sortRecord(poiCountByUs),
        japan: sortRecord(poiCountByJapan),
      },
      units: {
        china: [...visitedChina].sort(),
        japan: [...visitedJapan].sort(),
        us: [...visitedUs].sort(),
      },
      poiCountByCountry: sortRecord(poiCountByCountry),
      poiCountByUnit: {
        china: sortRecord(poiCountByChina),
        japan: sortRecord(poiCountByJapan),
        us: sortRecord(poiCountByUs),
      },
    },
    cities,
    pois,
    unlocated,
  }

  mkdirSync(dirname(OUTPUT_PATH), { recursive: true })
  writeFileSync(OUTPUT_PATH, JSON.stringify(dataset), 'utf8')

  console.log('\n✅ 同步完成！汇总：')
  console.log(`   国家点亮: ${dataset.stats.countries} | 展示城市: ${dataset.stats.cities}（已跳过无 POI 城市 ${skippedEmptyCities} 个）`)
  console.log(
    `   一级行政区: 中国 ${visitedChinaProvinces.size}/34 省 | 美国 ${visitedUs.size}/50 州 | 日本 ${visitedJapan.size}/47 都道府县`,
  )
  console.log(`   POI 已定位: ${pois.length} / ${dataset.stats.poisTotal} (待补坐标: ${unlocated.length})`)
  console.log(`   输出文件: ${OUTPUT_PATH}`)
}

main().catch((err) => {
  console.error('❌ 同步失败:', err)
  process.exit(1)
})

/**
 * 行政区划自动匹配模块（Node 端构建/同步时复用现有 TopoJSON 数据）。
 *
 * 1. 点位归属（Point-in-Polygon）：给定 WGS-84 坐标 [lng, lat]，自动判定所属
 *    - 世界国家 key（与 src/geo/countryKey.ts 100% 一致）
 *    - 中国地级市 adcode（370 市，含直辖市与港澳台）
 *    - 日本都道府县 ISO 3166-2 代码（47 个）
 *    - 美国州 ISO 3166-2 代码（51 个）
 *    对海边/离岛可能落在简化海岸线外侧几百米的点位，提供近邻距离容错。
 * 2. Notion Map 城市行归属匹配：结合 `国家` + `名称` 准确匹配国家与中/美/日细分行政区。
 */

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { geoCentroid, geoContains } from 'd3-geo'
import { feature } from 'topojson-client'
import { haversineKm } from './coords.mjs'

const require = createRequire(import.meta.url)
const countriesLib = require('i18n-iso-countries')
const zhLocale = require('i18n-iso-countries/langs/zh.json')
countriesLib.registerLocale(zhLocale)

const ROOT = resolve(import.meta.dirname, '..', '..')

/** 与 src/geo/countryKey.ts 保持一致 */
const KEY_OVERRIDES_BY_NAME = {
  'Ashmore and Cartier Is.': 'name:Ashmore and Cartier Is.',
}

function identifyCountry(f) {
  const nameEn = f.properties?.name ?? ''
  if (KEY_OVERRIDES_BY_NAME[nameEn]) return { key: KEY_OVERRIDES_BY_NAME[nameEn] }
  if (f.id != null) {
    const isoNumeric = String(f.id)
    return { key: isoNumeric, isoNumeric }
  }
  return { key: `name:${nameEn}` }
}

/** 常用中文国家名别名 → ISO 3166-1 数字编码 / Alpha-2 */
const COUNTRY_ALIASES = {
  中国: { numeric: '156', alpha2: 'cn' },
  中国大陆: { numeric: '156', alpha2: 'cn' },
  香港: { numeric: '344', alpha2: 'hk' },
  中国香港: { numeric: '344', alpha2: 'hk' },
  澳门: { numeric: '446', alpha2: 'mo' },
  中国澳门: { numeric: '446', alpha2: 'mo' },
  台湾: { numeric: '158', alpha2: 'tw' },
  中国台湾: { numeric: '158', alpha2: 'tw' },
  日本: { numeric: '392', alpha2: 'jp' },
  泰国: { numeric: '764', alpha2: 'th' },
  澳大利亚: { numeric: '036', alpha2: 'au' },
  澳洲: { numeric: '036', alpha2: 'au' },
  马来西亚: { numeric: '458', alpha2: 'my' },
  美国: { numeric: '840', alpha2: 'us' },
  英国: { numeric: '826', alpha2: 'gb' },
  韩国: { numeric: '410', alpha2: 'kr' },
  新加坡: { numeric: '702', alpha2: 'sg' },
  法国: { numeric: '250', alpha2: 'fr' },
  德国: { numeric: '276', alpha2: 'de' },
  意大利: { numeric: '380', alpha2: 'it' },
  瑞士: { numeric: '756', alpha2: 'ch' },
  西班牙: { numeric: '724', alpha2: 'es' },
  加拿大: { numeric: '124', alpha2: 'ca' },
  新西兰: { numeric: '554', alpha2: 'nz' },
  印度尼西亚: { numeric: '360', alpha2: 'id' },
  印尼: { numeric: '360', alpha2: 'id' },
  越南: { numeric: '704', alpha2: 'vn' },
  阿联酋: { numeric: '784', alpha2: 'ae' },
  土耳其: { numeric: '792', alpha2: 'tr' },
  格鲁吉亚: { numeric: '268', alpha2: 'ge' },
}

/** 常见海外/热门城市中心坐标兜底（同时支持带或不带「市」后缀，用于 0 POI 城市也能平滑飞跃） */
const FALLBACK_CITY_CENTERS = {
  悉尼: [151.2093, -33.8688],
  墨尔本: [144.9631, -37.8136],
  吉隆坡: [101.6869, 3.139],
  曼谷: [100.5018, 13.7563],
  清迈: [98.9853, 18.7883],
  普吉: [98.3923, 7.8804],
  新加坡: [103.8198, 1.3521],
  东京: [139.6917, 35.6895],
  东京都: [139.6917, 35.6895],
  京都: [135.7681, 35.0116],
  大阪: [135.5023, 34.6937],
  神户: [135.1955, 34.6901],
  奈良: [135.8048, 34.6851],
  札幌: [141.3545, 43.0618],
  小樽: [140.9947, 43.1907],
  登别: [141.1066, 42.4128],
  函馆: [140.7288, 41.7687],
  热海: [139.0777, 35.0962],
  伊东: [139.1021, 34.9672],
  宇治: [135.8005, 34.8843],
  富士吉田: [138.8079, 35.4875],
  横滨: [139.638, 35.4437],
  箱根: [139.1069, 35.2324],
  镰仓: [139.5467, 35.3192],
  名古屋: [136.9066, 35.1815],
  福冈: [130.4017, 33.5902],
  那霸: [127.6792, 26.2124],
  纽约: [-74.006, 40.7128],
  旧金山: [-122.4194, 37.7749],
  洛杉矶: [-118.2437, 34.0522],
  西雅图: [-122.3321, 47.6062],
  波士顿: [-71.0589, 42.3601],
  芝加哥: [-87.6298, 41.8781],
  华盛顿: [-77.0369, 38.9072],
  拉斯维加斯: [-115.1398, 36.1699],
  迈阿密: [-80.1918, 25.7617],
  圣地亚哥: [-117.1611, 32.7157],
  圣何塞: [-121.8863, 37.3382],
  奥斯汀: [-97.7431, 30.2672],
  休斯顿: [-95.3698, 29.7604],
  达拉斯: [-96.797, 32.7767],
  丹佛: [-104.9903, 39.7392],
  费城: [-75.1652, 39.9526],
  亚特兰大: [-84.388, 33.749],
  檀香山: [-157.8583, 21.3069],
  巴黎: [2.3522, 48.8566],
  罗马: [12.4964, 41.9028],
  第比利斯: [44.8271, 41.7151],
  卡兹别克: [44.6433, 42.6596],
}

/** 常见日本纯城市名 → 都道府县 ISO 3166-2 代码兜底（用于 0 POI 城市或无县前缀写法） */
const JAPAN_CITY_TO_PREF = {
  东京: 'JP-13',
  京都: 'JP-26',
  宇治: 'JP-26',
  大阪: 'JP-27',
  神户: 'JP-28',
  姬路: 'JP-28',
  奈良: 'JP-29',
  札幌: 'JP-01',
  小樽: 'JP-01',
  登别: 'JP-01',
  函馆: 'JP-01',
  富良野: 'JP-01',
  旭川: 'JP-01',
  热海: 'JP-22',
  伊东: 'JP-22',
  伊豆: 'JP-22',
  富士吉田: 'JP-19',
  河口湖: 'JP-19',
  横滨: 'JP-14',
  箱根: 'JP-14',
  镰仓: 'JP-14',
  名古屋: 'JP-23',
  福冈: 'JP-40',
  那霸: 'JP-47',
  冲绳: 'JP-47',
  仙台: 'JP-04',
  金泽: 'JP-17',
  广岛: 'JP-34',
  长崎: 'JP-42',
  熊本: 'JP-43',
  鹿儿岛: 'JP-46',
  轻井泽: 'JP-20',
  日光: 'JP-09',
  高松: 'JP-37',
  松山: 'JP-38',
}

/** 常见美国纯城市名 → 州 ISO 3166-2 代码兜底 */
const US_CITY_TO_STATE = {
  旧金山: 'US-CA',
  洛杉矶: 'US-CA',
  圣地亚哥: 'US-CA',
  圣何塞: 'US-CA',
  帕洛阿尔托: 'US-CA',
  硅谷: 'US-CA',
  纽约: 'US-NY',
  西雅图: 'US-WA',
  波士顿: 'US-MA',
  芝加哥: 'US-IL',
  华盛顿: 'US-DC',
  拉斯维加斯: 'US-NV',
  迈阿密: 'US-FL',
  奥兰多: 'US-FL',
  奥斯汀: 'US-TX',
  休斯顿: 'US-TX',
  达拉斯: 'US-TX',
  丹佛: 'US-CO',
  费城: 'US-PA',
  匹兹堡: 'US-PA',
  亚特兰大: 'US-GA',
  檀香山: 'US-HI',
  火奴鲁鲁: 'US-HI',
  夏威夷: 'US-HI',
  凤凰城: 'US-AZ',
  盐湖城: 'US-UT',
  新奥尔良: 'US-LA',
  底特律: 'US-MI',
  明尼阿波利斯: 'US-MN',
  波特兰: 'US-OR',
  纳什维尔: 'US-TN',
  安克雷奇: 'US-AK',
}

/** 中国省级前缀，用于识别没有连字符的写法如「广东广州」 */
const CHINA_PROVINCES = [
  '黑龙江',
  '内蒙古',
  '新疆',
  '西藏',
  '宁夏',
  '广西',
  '北京',
  '天津',
  '上海',
  '重庆',
  '河北',
  '山西',
  '辽宁',
  '吉林',
  '江苏',
  '浙江',
  '安徽',
  '福建',
  '江西',
  '山东',
  '河南',
  '湖北',
  '湖南',
  '广东',
  '海南',
  '四川',
  '贵州',
  '云南',
  '陕西',
  '甘肃',
  '青海',
  '台湾',
  '香港',
  '澳门',
]

/** 城市名常见笔误纠正（仅用于地理匹配与搜索，保留 Notion 原名展示时可选择规范化） */
const MAP_NAME_TYPOS = {
  东京毒: '东京都',
}

export function normalizeCityRawName(raw) {
  const cleaned = String(raw || '')
    .replace(/<[^>]+>/g, '')
    .trim()
  return MAP_NAME_TYPOS[cleaned] ?? cleaned
}

/** 剥离 Notion 国家标签中的国旗 Emoji 等前缀（如 "🇨🇳 中国" → "中国"） */
export function normalizeCountryRawName(raw) {
  return String(raw || '')
    .replace(/(?:\p{Regional_Indicator}|\p{Extended_Pictographic}|[\uFE0E\uFE0F\u{E0020}-\u{E007F}]|\u200D)+/gu, '')
    .trim()
}

/** 解析 Notion Map 表中的城市行名称，拆出省/都道府县与城市名 */
export function parseMapCityName(rawName, country = '') {
  const name = normalizeCityRawName(rawName)
  const cleanCountry = normalizeCountryRawName(country)
  const parts = name
    .split(/[-—–·\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  if (parts.length >= 2) {
    return {
      displayName: name,
      admin1: parts[0],
      city: parts.slice(1).join(''),
    }
  }

  // 处理中国无连字符写法（如「广东广州」→ 广东 + 广州）
  if (cleanCountry === '中国' || !cleanCountry) {
    for (const prov of CHINA_PROVINCES) {
      if (name.startsWith(prov) && name.length > prov.length) {
        const rest = name.slice(prov.length).replace(/^[省市自治区]/, '')
        if (rest) {
          return { displayName: name, admin1: prov, city: rest }
        }
      }
    }
  }

  return { displayName: name, admin1: '', city: name }
}

/** 中文国家名 → { numeric, alpha2 } */
export function resolveCountryMeta(zhCountry) {
  const trimmed = normalizeCountryRawName(zhCountry)
  if (!trimmed) return null
  if (COUNTRY_ALIASES[trimmed]) return COUNTRY_ALIASES[trimmed]

  const alpha2 = countriesLib.getAlpha2Code(trimmed, 'zh')
  if (alpha2) {
    const numeric = countriesLib.alpha2ToNumeric(alpha2)
    if (numeric) return { numeric: String(numeric).padStart(3, '0'), alpha2: alpha2.toLowerCase() }
  }
  return null
}

function loadJson(absPath) {
  return JSON.parse(readFileSync(absPath, 'utf8'))
}

function buildSearchableIndex(features, getKey, getCenter) {
  return features.map((f) => {
    const center = getCenter ? getCenter(f) : geoCentroid(f)
    return {
      key: getKey(f),
      feature: f,
      center, // [lng, lat]
    }
  })
}

function findContainingOrNearest(index, lng, lat, maxFallbackKm) {
  const point = [lng, lat]
  for (const item of index) {
    if (geoContains(item.feature, point)) return item.key
  }
  // 海岸线 / 岛屿简化容错：取最近的行政区质心
  let bestKey = null
  let bestDist = maxFallbackKm
  for (const item of index) {
    const [cLng, cLat] = item.center
    if (!Number.isFinite(cLng) || !Number.isFinite(cLat)) continue
    const d = haversineKm(lat, lng, cLat, cLng)
    if (d < bestDist) {
      bestDist = d
      bestKey = item.key
    }
  }
  return bestKey
}

export function createRegionMatcher() {
  const worldTopo = loadJson(resolve(ROOT, 'node_modules/world-atlas/countries-50m.json'))
  const chinaTopo = loadJson(resolve(ROOT, 'src/data/china/china-cities.json'))
  const japanTopo = loadJson(resolve(ROOT, 'src/data/japan/japan-prefectures.json'))
  const usTopo = loadJson(resolve(ROOT, 'src/data/us/us-states.json'))

  const worldFc = feature(worldTopo, worldTopo.objects.countries)
  const chinaFc = feature(chinaTopo, chinaTopo.objects.cities)
  const japanFc = feature(japanTopo, japanTopo.objects.prefectures)
  const usFc = feature(usTopo, usTopo.objects.states)

  const worldIndex = buildSearchableIndex(
    worldFc.features.filter((f) => String(f.id) !== '010'),
    (f) => identifyCountry(f).key,
  )
  const chinaIndex = buildSearchableIndex(
    chinaFc.features,
    (f) => f.properties.adcode,
    (f) => f.properties.center ?? geoCentroid(f),
  )
  const japanIndex = buildSearchableIndex(japanFc.features, (f) => f.properties.code)
  const usIndex = buildSearchableIndex(usFc.features, (f) => f.properties.code)

  /** 由中国市 adcode 推导世界地图国家 key（156/344/446/158） */
  function worldKeyForChinaAdcode(adcode) {
    const prefix = String(adcode).slice(0, 2)
    if (prefix === '71') return '158'
    if (prefix === '81') return '344'
    if (prefix === '82') return '446'
    return '156'
  }

  /** 按经纬度自动归属到国家及精细行政区 */
  function matchPoint(lng, lat) {
    let chinaAdcode = null
    let japanCode = null
    let usCode = null

    // 先判断精细地图范围，精度更高（例如香港、冲绳、沿海城市）
    if (lng >= 73 && lng <= 136 && lat >= 3 && lat <= 54) {
      chinaAdcode = findContainingOrNearest(chinaIndex, lng, lat, 35)
    }
    if (!chinaAdcode && lng >= 122 && lng <= 154 && lat >= 23.5 && lat <= 46) {
      japanCode = findContainingOrNearest(japanIndex, lng, lat, 40)
    }
    if (!chinaAdcode && !japanCode && lng >= -180 && lng <= -65 && lat >= 18 && lat <= 72) {
      usCode = findContainingOrNearest(usIndex, lng, lat, 50)
    }

    let countryKey = null
    if (chinaAdcode) {
      countryKey = worldKeyForChinaAdcode(chinaAdcode)
    } else if (japanCode) {
      countryKey = '392'
    } else if (usCode) {
      countryKey = '840'
    } else {
      countryKey = findContainingOrNearest(worldIndex, lng, lat, 80)
    }

    return { countryKey, chinaAdcode, japanCode, usCode }
  }

  /** 按 Notion Map 城市行名称匹配行政区与默认中心坐标 */
  function matchMapRow(rawName, countryName) {
    const cleanCountry = normalizeCountryRawName(countryName)
    const parsed = parseMapCityName(rawName, cleanCountry)
    const countryMeta = resolveCountryMeta(cleanCountry)
    let countryKey = countryMeta?.numeric ?? null
    let chinaAdcode = null
    let chinaProvince = null
    let japanCode = null
    let usCode = null
    const cityShort = parsed.city.replace(/市$/, '')
    let fallbackCenter =
      FALLBACK_CITY_CENTERS[parsed.city] ??
      FALLBACK_CITY_CENTERS[cityShort] ??
      FALLBACK_CITY_CENTERS[parsed.displayName] ??
      null

    // 匹配中国地级市（同时自动反查所属省级行政区）
    if (cleanCountry === '中国' || countryKey === '156' || parsed.city === '香港' || parsed.city === '澳门') {
      const stripSuffix = (s) =>
        s.replace(/(?:特别行政区|自治州|地区|盟|市|县|省|自治区)$/, '')
      const targetCity = stripSuffix(parsed.city)
      const targetProv = stripSuffix(parsed.admin1)

      const matched = chinaFc.features.find((f) => {
        const p = f.properties
        const cityNorm = stripSuffix(p.name)
        const provNorm = stripSuffix(p.provinceName)
        if (cityNorm === targetCity) {
          return !targetProv || provNorm === targetProv
        }
        return p.name === parsed.city || p.name.startsWith(targetCity)
      })
      if (matched) {
        chinaAdcode = matched.properties.adcode
        chinaProvince = matched.properties.province
        if (!parsed.admin1) parsed.admin1 = matched.properties.provinceName
        countryKey = worldKeyForChinaAdcode(chinaAdcode)
        fallbackCenter = matched.properties.center ?? geoCentroid(matched)
      }
    }

    // 匹配日本都道府县（支持纯城市名如「札幌」「京都」「伊东」）
    if (cleanCountry === '日本' || countryKey === '392') {
      const stripJp = (s) => s.replace(/[都道府県县府市]$/, '')
      const candidates = [parsed.admin1, parsed.city, cityShort, parsed.displayName]
        .filter(Boolean)
        .map(stripJp)

      for (const c of candidates) {
        if (JAPAN_CITY_TO_PREF[c]) {
          japanCode = JAPAN_CITY_TO_PREF[c]
          break
        }
      }
      if (!japanCode) {
        const matched = japanFc.features.find((f) => {
          const nameNorm = stripJp(f.properties.name)
          const jaNorm = stripJp(f.properties.nameJa)
          return candidates.some((c) => c && (nameNorm === c || jaNorm === c))
        })
        if (matched) {
          japanCode = matched.properties.code
        }
      }
      if (japanCode) {
        countryKey = '392'
        if (!fallbackCenter) {
          const feat = japanFc.features.find((f) => f.properties.code === japanCode)
          if (feat) fallbackCenter = geoCentroid(feat)
        }
      }
    }

    // 匹配美国州（支持纯城市名如「旧金山」「纽约」「西雅图」）
    if (cleanCountry === '美国' || countryKey === '840') {
      const candidates = [parsed.admin1, parsed.city, cityShort, parsed.displayName].filter(Boolean)
      for (const c of candidates) {
        if (US_CITY_TO_STATE[c]) {
          usCode = US_CITY_TO_STATE[c]
          break
        }
      }
      if (!usCode) {
        const matched = usFc.features.find((f) =>
          candidates.some(
            (c) =>
              f.properties.name === c ||
              f.properties.name.replace(/州$/, '') === c.replace(/州$/, '') ||
              f.properties.nameEn.toLowerCase() === c.toLowerCase() ||
              f.properties.abbr.toLowerCase() === c.toLowerCase(),
          ),
        )
        if (matched) usCode = matched.properties.code
      }
      if (usCode) {
        countryKey = '840'
        if (!fallbackCenter) {
          const feat = usFc.features.find((f) => f.properties.code === usCode)
          if (feat) fallbackCenter = geoCentroid(feat)
        }
      }
    }

    // 国家质心兜底
    if (!fallbackCenter && countryKey) {
      const w = worldIndex.find((item) => item.key === countryKey)
      if (w) fallbackCenter = w.center
    }

    return {
      parsed,
      countryMeta,
      countryKey,
      chinaAdcode,
      chinaProvince,
      japanCode,
      usCode,
      fallbackCenter,
    }
  }

  return {
    matchPoint,
    matchMapRow,
    chinaByAdcode: new Map(chinaFc.features.map((f) => [f.properties.adcode, f.properties])),
    japanByCode: new Map(japanFc.features.map((f) => [f.properties.code, f.properties])),
    usByCode: new Map(usFc.features.map((f) => [f.properties.code, f.properties])),
    alpha2ForNumeric: (numeric) => {
      const norm = String(numeric || '').padStart(3, '0')
      if (norm === '344') return 'HK'
      if (norm === '446') return 'MO'
      if (norm === '158') return 'TW'
      const a2 = countriesLib.numericToAlpha2(norm)
      return a2 ? a2.toUpperCase() : ''
    },
    zhNameForNumeric: (numeric) => {
      const norm = String(numeric || '').padStart(3, '0')
      if (norm === '156') return '中国'
      if (norm === '344') return '中国香港'
      if (norm === '446') return '中国澳门'
      if (norm === '158') return '中国台湾'
      if (norm === '360') return '印度尼西亚'
      return countriesLib.getName(norm, 'zh') || norm
    },
  }
}

/**
 * WGS-84 坐标校验、解析与球面距离计算。
 *
 * 所有 POI 坐标均在 Notion `坐标` 列中以标准 WGS-84（lat, lng）直接维护，
 * 本模块不再做任何第三方地理编码或 GCJ-02 转换。
 */

const PI = Math.PI

/** 球面两点距离（公里） */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function isValidLatLng(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
  )
}

/** 解析存放在 Notion `坐标` 列的标准 WGS-84 文本："lat, lng" */
export function parseCoordText(text) {
  if (!text) return null
  const match = String(text)
    .trim()
    .match(/(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)/)
  if (!match) return null
  const a = Number(match[1])
  const b = Number(match[2])
  // 若第一位超出纬度范围（或明显为中国西部经度在前写法），自动调换为 lat, lng
  if (Math.abs(a) > 90 || (a >= 73 && a <= 90 && b >= 18 && b <= 54)) {
    return isValidLatLng(b, a) ? { lat: b, lng: a } : null
  }
  return isValidLatLng(a, b) ? { lat: a, lng: b } : null
}

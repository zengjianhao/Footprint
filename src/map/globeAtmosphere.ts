import type { Map as MapLibreMap } from 'maplibre-gl'

interface DistantStar {
  x: number
  y: number
  r: number
  alpha: number
  tint: string
}

// 与 AirTrace 同源的克制深空远景星点（纯静态确定性分布，低存在感不抢前景白点）
const DISTANT_STARS: readonly DistantStar[] = (() => {
  const stars: DistantStar[] = []
  let seed = 4219
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const tints = ['#F8FAFC', '#E2E8F0', '#CBD5E1', '#BAE6FD', '#F1F5F9']
  for (let i = 0; i < 110; i += 1) {
    const x = rand()
    const y = rand()
    const power = rand() ** 2.2
    stars.push({
      x,
      y,
      r: 0.55 + power * 0.57,
      alpha: 0.08 + power * 0.22,
      tint: tints[Math.floor(rand() * tints.length)],
    })
  }
  return stars
})()

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export interface ProjectedGlobeMetrics {
  cx: number
  cy: number
  radius: number
  rOverD: number
  camToCenter: number
  globeRadiusWorld: number
  distToCenter: number
  zoom: number
  lng: number
  lat: number
}

/**
 * 精确计算 MapLibre `vertical-perspective` 3D 地球在屏幕上的球心与投影半径（CSS px），
 * 与引擎内部的 Kp(camera) 透视投影数学 1:1 严格一致。
 */
export function computeProjectedGlobe(
  map: MapLibreMap,
  height: number,
): ProjectedGlobeMetrics {
  const center = map.getCenter()
  const zoom = map.getZoom()
  const fovRad = (map.getVerticalFieldOfView() * Math.PI) / 180
  const camToCenter = (0.5 / Math.tan(fovRad / 2)) * height
  const worldSize = 512 * 2 ** zoom
  const cosLat = Math.cos((Math.min(Math.abs(center.lat), 85.051129) * Math.PI) / 180)
  const globeRadiusWorld = worldSize / (2 * Math.PI * cosLat)
  const distToCenter = camToCenter + globeRadiusWorld
  const radius =
    (camToCenter * globeRadiusWorld) /
    Math.sqrt(Math.max(1, distToCenter * distToCenter - globeRadiusWorld * globeRadiusWorld))

  const projected = map.project(center)
  return {
    cx: projected.x,
    cy: projected.y,
    radius,
    rOverD: globeRadiusWorld / distToCenter,
    camToCenter,
    globeRadiusWorld,
    distToCenter,
    zoom,
    lng: center.lng,
    lat: center.lat,
  }
}

/**
 * 在 MapLibre 3D 球面之上叠加与 AirTrace 同款的立体球面光影、360° 冰蓝大气外晕、
 * 内缘菲涅尔反光与深空微弱星点，让黑曜石地球具有真实的球体体量与通透边缘；
 * 放大进入国家/城市后自动平滑淡出，不影响近景清晰度。
 */
export function renderGlobeAtmosphere(
  ctx: CanvasRenderingContext2D,
  map: MapLibreMap,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height)
  if (width <= 0 || height <= 0) return

  const { cx, cy, radius, zoom, lng, lat } = computeProjectedGlobe(map, height)
  const sphereFade = clamp01((4.35 - zoom) / 1.15)
  if (sphereFade <= 0.005 || radius < 20) return

  const starFade = clamp01((3.3 - zoom) / 0.95)

  // 1. 深空极微弱远景星点（随转球微视差移动，仅出现在大气晕之外）
  if (starFade > 0.01) {
    const pxShift = ((-lng + 127) * 0.72) % width
    const pyShift = ((lat + 18) * 0.62) % height
    const innerCutoff = radius * 1.06
    const haloSpan = radius * 0.28

    ctx.save()
    for (const st of DISTANT_STARS) {
      let sx = (st.x * width + pxShift) % width
      let sy = (st.y * height + pyShift) % height
      if (sx < 0) sx += width
      if (sy < 0) sy += height

      const dist = Math.hypot(sx - cx, sy - cy)
      if (dist < innerCutoff) continue

      const haloAtten = Math.min(1, (dist - innerCutoff) / haloSpan)
      const alpha = st.alpha * haloAtten * starFade
      if (alpha <= 0.015) continue

      ctx.beginPath()
      ctx.arc(sx, sy, st.r, 0, Math.PI * 2)
      ctx.fillStyle = st.tint
      ctx.globalAlpha = alpha
      ctx.fill()
    }
    ctx.restore()
  }

  ctx.save()
  ctx.globalAlpha = sphereFade

  // 2. AirTrace 同款 360° 外层冰蓝大气日冕光晕（用 evenodd 镂空球体内部，只向外柔和扩散）
  const outerHaloR = radius * 1.25
  const corona = ctx.createRadialGradient(cx, cy, radius * 0.94, cx, cy, outerHaloR)
  corona.addColorStop(0, 'rgba(147, 197, 253, 0.25)')
  corona.addColorStop(0.26, 'rgba(96, 165, 250, 0.125)')
  corona.addColorStop(0.58, 'rgba(56, 189, 248, 0.04)')
  corona.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, outerHaloR, 0, Math.PI * 2)
  ctx.arc(cx, cy, Math.max(1, radius - 0.5), 0, Math.PI * 2, true)
  ctx.fillStyle = corona
  ctx.fill('evenodd')
  ctx.restore()

  // 3. 球体内部 3D 体积光影 + 边缘菲涅尔蓝光（赋予真实球体的凸起体量感）
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.clip()

  // 3a. 左上柔光受光面（对应 AirTrace 海洋 #151924 球面高光）
  const domeLight = ctx.createRadialGradient(
    cx - radius * 0.27,
    cy - radius * 0.27,
    radius * 0.03,
    cx - radius * 0.12,
    cy - radius * 0.12,
    radius * 0.92,
  )
  domeLight.addColorStop(0, 'rgba(182, 210, 250, 0.13)')
  domeLight.addColorStop(0.42, 'rgba(125, 160, 215, 0.045)')
  domeLight.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = domeLight
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

  // 3b. 球面边缘自然曲率暗角（让球体边缘向深处自然转折）
  const limbShadow = ctx.createRadialGradient(
    cx - radius * 0.18,
    cy - radius * 0.18,
    radius * 0.46,
    cx,
    cy,
    radius * 1.02,
  )
  limbShadow.addColorStop(0, 'rgba(0, 0, 0, 0)')
  limbShadow.addColorStop(0.62, 'rgba(3, 6, 14, 0.12)')
  limbShadow.addColorStop(0.88, 'rgba(2, 5, 12, 0.34)')
  limbShadow.addColorStop(1, 'rgba(4, 10, 24, 0.44)')
  ctx.fillStyle = limbShadow
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

  // 3c. AirTrace 同款 360° 内缘菲涅尔冰蓝反光（0.76R -> 1.0R）
  const innerRim = ctx.createRadialGradient(cx, cy, radius * 0.75, cx, cy, radius)
  innerRim.addColorStop(0, 'rgba(147, 197, 253, 0)')
  innerRim.addColorStop(0.64, 'rgba(147, 197, 253, 0.055)')
  innerRim.addColorStop(0.88, 'rgba(186, 222, 255, 0.165)')
  innerRim.addColorStop(1, 'rgba(224, 242, 254, 0.35)')
  ctx.fillStyle = innerRim
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2)

  ctx.restore()

  // 4. AirTrace 同款 1px 冰蓝玻璃高光边缘细环
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.28)'
  ctx.lineWidth = 1.05
  ctx.stroke()

  ctx.restore()
}

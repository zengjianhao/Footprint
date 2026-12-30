import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { CircularFlag } from '../components/CircularFlag'
import { ADMIN_CATALOG } from '../data/footprints'
import type { FootprintDataset } from '../data/footprints'
import type { StarMapSnapshot } from './StarMap'

export const POSTER_WIDTH = 1200
export const POSTER_HEIGHT = 1600
export const POSTER_SCALE = 2
export const POSTER_PIXEL_WIDTH = POSTER_WIDTH * POSTER_SCALE // 2400
export const POSTER_PIXEL_HEIGHT = POSTER_HEIGHT * POSTER_SCALE // 3200

export interface FootprintPosterInput {
  snapshot: StarMapSnapshot
  dataset: FootprintDataset
  focusLabel?: string
}

interface FlagLayoutSpec {
  rows: Array<Array<{ kind: 'flag'; code: string } | { kind: 'overflow'; count: number }>>
  diameter: number
  step: number
  ringWidth: number
  rowGap: number
  totalHeight: number
}

interface PosterStar {
  x: number
  y: number
  r: number
  alpha: number
  tint: string
}

const POSTER_STARS: readonly PosterStar[] = (() => {
  const stars: PosterStar[] = []
  let seed = 7919
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
  const tints = ['#F8FAFC', '#E2E8F0', '#CBD5E1', '#BAE6FD', '#F1F5F9']
  for (let i = 0; i < 84; i += 1) {
    const x = rand()
    const y = rand()
    const power = rand() ** 2.2
    stars.push({
      x,
      y,
      r: 0.7 + power * 0.9,
      alpha: 0.08 + power * 0.24,
      tint: tints[Math.floor(rand() * tints.length)],
    })
  }
  return stars
})()

function computeAdaptiveFlagLayout(countryCodes: readonly string[]): FlagLayoutSpec {
  const n = countryCodes.length
  if (n === 0) {
    return { rows: [], diameter: 0, step: 0, ringWidth: 0, rowGap: 0, totalHeight: 0 }
  }
  if (n <= 12) {
    return {
      rows: [countryCodes.map((code) => ({ kind: 'flag', code }))],
      diameter: 56,
      step: 46,
      ringWidth: 4,
      rowGap: 0,
      totalHeight: 56,
    }
  }
  if (n <= 22) {
    return {
      rows: [countryCodes.map((code) => ({ kind: 'flag', code }))],
      diameter: 46,
      step: 38,
      ringWidth: 3.5,
      rowGap: 0,
      totalHeight: 46,
    }
  }
  if (n <= 36) {
    const topCount = Math.ceil(n / 2)
    const items = countryCodes.map((code) => ({ kind: 'flag' as const, code }))
    return {
      rows: [items.slice(0, topCount), items.slice(topCount)],
      diameter: 42,
      step: 34,
      ringWidth: 3,
      rowGap: 10,
      totalHeight: 42 * 2 + 10,
    }
  }
  const visible = countryCodes.slice(0, 35).map((code) => ({ kind: 'flag' as const, code }))
  const allSlots: Array<{ kind: 'flag'; code: string } | { kind: 'overflow'; count: number }> = [
    ...visible,
    { kind: 'overflow', count: n - 35 },
  ]
  return {
    rows: [allSlots.slice(0, 18), allSlots.slice(18)],
    diameter: 40,
    step: 33,
    ringWidth: 3,
    rowGap: 10,
    totalHeight: 40 * 2 + 10,
  }
}

function dateStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const normalized = svgMarkup.includes('xmlns=')
      ? svgMarkup
      : svgMarkup.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = (err) => reject(err)
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`
  })
}

async function rasterizeCircularFlag(
  countryCode: string,
  sizePx: number,
): Promise<HTMLImageElement> {
  const markup = renderToStaticMarkup(
    React.createElement(CircularFlag, {
      countryCode,
      size: Math.round(sizePx * POSTER_SCALE * 2),
    }),
  )
  return loadSvgImage(markup)
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tile = document.createElement('canvas')
  tile.width = 128
  tile.height = 128
  const tctx = tile.getContext('2d')
  if (!tctx) return
  const imgData = tctx.createImageData(128, 128)
  const data = imgData.data
  let seed = 13379
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647
    const v = seed & 255
    data[i] = v
    data[i + 1] = v
    data[i + 2] = v
    data[i + 3] = 10
  }
  tctx.putImageData(imgData, 0, 0)
  const pat = ctx.createPattern(tile, 'repeat')
  if (pat) {
    ctx.save()
    ctx.scale(1 / POSTER_SCALE, 1 / POSTER_SCALE)
    ctx.fillStyle = pat
    ctx.fillRect(0, 0, w * POSTER_SCALE, h * POSTER_SCALE)
    ctx.restore()
  }
}

function drawBiometricGlyph(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save()
  ctx.strokeStyle = 'rgba(186, 184, 177, 0.8)'
  ctx.lineWidth = 1.9
  const w = 24
  const h = 16
  drawRoundedRectPath(ctx, x, y, w, h, 2.2)
  ctx.stroke()

  const midY = y + h / 2
  ctx.beginPath()
  ctx.moveTo(x, midY)
  ctx.lineTo(x + 7.4, midY)
  ctx.moveTo(x + w - 7.4, midY)
  ctx.lineTo(x + w, midY)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(x + w / 2, midY, 3.6, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

function drawSphereHero(
  ctx: CanvasRenderingContext2D,
  snapshot: StarMapSnapshot,
  globeCx: number,
  globeCy: number,
  globeRadius: number,
  topBound: number,
  bottomBound: number,
): void {
  const { canvas: srcCanvas, cssWidth, cssHeight, globe } = snapshot
  const scaleX = srcCanvas.width / cssWidth
  const scaleY = srcCanvas.height / cssHeight
  const srcCx = globe.cx * scaleX
  const srcCy = globe.cy * scaleY
  const srcR = globe.radius * ((scaleX + scaleY) / 2)

  // 1. Subtle distant starfield in upper sky (strictly outside atmosphere corona)
  ctx.save()
  const innerCutoff = globeRadius * 1.07
  const haloSpan = globeRadius * 0.28
  for (const st of POSTER_STARS) {
    const sx = 64 + st.x * (POSTER_WIDTH - 128)
    const sy = topBound + st.y * (bottomBound - topBound)
    const dist = Math.hypot(sx - globeCx, sy - globeCy)
    if (dist < innerCutoff) continue
    const atten = Math.min(1, (dist - innerCutoff) / haloSpan)
    const alpha = st.alpha * atten
    if (alpha <= 0.015) continue
    ctx.beginPath()
    ctx.arc(sx, sy, st.r, 0, Math.PI * 2)
    ctx.fillStyle = st.tint
    ctx.globalAlpha = alpha
    ctx.fill()
  }
  ctx.restore()

  // 2. 360° outer ice-blue atmospheric corona (exact AirTrace & live globe DNA)
  const outerHaloR = globeRadius * 1.26
  const corona = ctx.createRadialGradient(
    globeCx,
    globeCy,
    globeRadius * 0.94,
    globeCx,
    globeCy,
    outerHaloR,
  )
  corona.addColorStop(0, 'rgba(147, 197, 253, 0.26)')
  corona.addColorStop(0.26, 'rgba(96, 165, 250, 0.13)')
  corona.addColorStop(0.58, 'rgba(56, 189, 248, 0.042)')
  corona.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.save()
  ctx.beginPath()
  ctx.arc(globeCx, globeCy, outerHaloR, 0, Math.PI * 2)
  ctx.arc(globeCx, globeCy, Math.max(1, globeRadius - 0.5), 0, Math.PI * 2, true)
  ctx.fillStyle = corona
  ctx.fill('evenodd')
  ctx.restore()

  // 3. Circular-clipped live WebGL 3D Obsidian Earth + spherical lighting overlays
  ctx.save()
  ctx.beginPath()
  ctx.arc(globeCx, globeCy, globeRadius, 0, Math.PI * 2)
  ctx.clip()

  ctx.fillStyle = '#070a12'
  ctx.fillRect(
    globeCx - globeRadius,
    globeCy - globeRadius,
    globeRadius * 2,
    globeRadius * 2,
  )

  ctx.drawImage(
    srcCanvas,
    srcCx - srcR,
    srcCy - srcR,
    srcR * 2,
    srcR * 2,
    globeCx - globeRadius,
    globeCy - globeRadius,
    globeRadius * 2,
    globeRadius * 2,
  )

  // Upper-left soft dome highlight
  const domeLight = ctx.createRadialGradient(
    globeCx - globeRadius * 0.27,
    globeCy - globeRadius * 0.27,
    globeRadius * 0.03,
    globeCx - globeRadius * 0.12,
    globeCy - globeRadius * 0.12,
    globeRadius * 0.92,
  )
  domeLight.addColorStop(0, 'rgba(182, 210, 250, 0.13)')
  domeLight.addColorStop(0.42, 'rgba(125, 160, 215, 0.045)')
  domeLight.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = domeLight
  ctx.fillRect(
    globeCx - globeRadius,
    globeCy - globeRadius,
    globeRadius * 2,
    globeRadius * 2,
  )

  // Spherical curvature limb depth shadow
  const limbShadow = ctx.createRadialGradient(
    globeCx - globeRadius * 0.18,
    globeCy - globeRadius * 0.18,
    globeRadius * 0.46,
    globeCx,
    globeCy,
    globeRadius * 1.02,
  )
  limbShadow.addColorStop(0, 'rgba(0, 0, 0, 0)')
  limbShadow.addColorStop(0.62, 'rgba(3, 6, 14, 0.12)')
  limbShadow.addColorStop(0.88, 'rgba(2, 5, 12, 0.34)')
  limbShadow.addColorStop(1, 'rgba(4, 10, 24, 0.44)')
  ctx.fillStyle = limbShadow
  ctx.fillRect(
    globeCx - globeRadius,
    globeCy - globeRadius,
    globeRadius * 2,
    globeRadius * 2,
  )

  // 360° inner Fresnel ice-blue rim reflection
  const innerRim = ctx.createRadialGradient(
    globeCx,
    globeCy,
    globeRadius * 0.75,
    globeCx,
    globeCy,
    globeRadius,
  )
  innerRim.addColorStop(0, 'rgba(147, 197, 253, 0)')
  innerRim.addColorStop(0.64, 'rgba(147, 197, 253, 0.055)')
  innerRim.addColorStop(0.88, 'rgba(186, 222, 255, 0.165)')
  innerRim.addColorStop(1, 'rgba(224, 242, 254, 0.35)')
  ctx.fillStyle = innerRim
  ctx.fillRect(
    globeCx - globeRadius,
    globeCy - globeRadius,
    globeRadius * 2,
    globeRadius * 2,
  )
  ctx.restore()

  // 4. Crisp 1.2px specular glass rim ring
  ctx.save()
  ctx.beginPath()
  ctx.arc(globeCx, globeCy, globeRadius, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(191, 219, 254, 0.3)'
  ctx.lineWidth = 1.25
  ctx.stroke()
  ctx.restore()
}

function drawFramedMapHero(
  ctx: CanvasRenderingContext2D,
  snapshot: StarMapSnapshot,
  frameX: number,
  frameY: number,
  frameW: number,
  frameH: number,
): void {
  const { canvas: srcCanvas } = snapshot
  const radius = 26

  ctx.save()
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, radius)
  ctx.clip()

  ctx.fillStyle = '#070a12'
  ctx.fillRect(frameX, frameY, frameW, frameH)

  // Cover-crop live WebGL canvas centered cleanly inside the architectural frame
  const srcRatio = srcCanvas.width / srcCanvas.height
  const dstRatio = frameW / frameH
  let sx = 0
  let sy = 0
  let sw = srcCanvas.width
  let sh = srcCanvas.height
  if (srcRatio > dstRatio) {
    sw = srcCanvas.height * dstRatio
    sx = (srcCanvas.width - sw) / 2
  } else {
    sh = srcCanvas.width / dstRatio
    sy = (srcCanvas.height - sh) / 2
  }
  ctx.drawImage(srcCanvas, sx, sy, sw, sh, frameX, frameY, frameW, frameH)

  // Subtle architectural edge vignette so the map blends softly into obsidian
  const edgeVig = ctx.createRadialGradient(
    frameX + frameW / 2,
    frameY + frameH / 2,
    Math.min(frameW, frameH) * 0.34,
    frameX + frameW / 2,
    frameY + frameH / 2,
    Math.max(frameW, frameH) * 0.72,
  )
  edgeVig.addColorStop(0, 'rgba(0, 0, 0, 0)')
  edgeVig.addColorStop(1, 'rgba(5, 6, 8, 0.34)')
  ctx.fillStyle = edgeVig
  ctx.fillRect(frameX, frameY, frameW, frameH)
  ctx.restore()

  // Crisp glass rim around framed viewport
  ctx.save()
  drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, radius)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()
}

/**
 * 渲染 1200×1600 @ 2× (2400×3200 PNG) AirTrace 同脉 Silver Gelatin 黑曜石足迹护照海报。
 */
export async function renderFootprintPosterCanvas(
  input: FootprintPosterInput,
): Promise<HTMLCanvasElement> {
  const { snapshot, dataset, focusLabel } = input
  const W = POSTER_WIDTH
  const H = POSTER_HEIGHT
  const padX = 88
  const contentW = W - padX * 2

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_PIXEL_WIDTH
  canvas.height = POSTER_PIXEL_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')

  ctx.setTransform(POSTER_SCALE, 0, 0, POSTER_SCALE, 0, 0)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const DISPLAY_FONT =
    '"Space Grotesk", "SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif'
  const MONO_FONT = '"JetBrains Mono", "SF Mono", ui-monospace, "Cascadia Mono", Menlo, monospace'

  // ==================== 1. SILVER GELATIN (#08) OBSIDIAN BACKDROP ====================
  const baseGrad = ctx.createLinearGradient(0, 0, W * 0.45, H)
  baseGrad.addColorStop(0, '#121317')
  baseGrad.addColorStop(0.45, '#090A0D')
  baseGrad.addColorStop(1, '#050608')
  ctx.fillStyle = baseGrad
  ctx.fillRect(0, 0, W, H)

  const topRightGlow = ctx.createRadialGradient(
    W * 0.9,
    H * 0.05,
    10,
    W * 0.9,
    H * 0.05,
    W * 0.9,
  )
  topRightGlow.addColorStop(0, 'rgba(186, 184, 177, 0.14)')
  topRightGlow.addColorStop(0.42, 'rgba(84, 85, 88, 0.08)')
  topRightGlow.addColorStop(1, 'rgba(9, 10, 13, 0)')
  ctx.fillStyle = topRightGlow
  ctx.fillRect(0, 0, W, H)

  const bottomLeftGlow = ctx.createRadialGradient(
    W * 0.08,
    H * 0.96,
    10,
    W * 0.08,
    H * 0.96,
    W * 0.72,
  )
  bottomLeftGlow.addColorStop(0, 'rgba(244, 243, 238, 0.065)')
  bottomLeftGlow.addColorStop(1, 'rgba(9, 10, 13, 0)')
  ctx.fillStyle = bottomLeftGlow
  ctx.fillRect(0, 0, W, H)

  ctx.save()
  ctx.globalAlpha = 0.045
  ctx.strokeStyle = '#F4F3EE'
  ctx.lineWidth = 2
  for (let x = -H; x < W + H; x += 28) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + H * 0.42, H)
    ctx.stroke()
  }
  ctx.restore()

  drawFilmGrain(ctx, W, H)

  ctx.save()
  ctx.strokeStyle = 'rgba(244, 243, 238, 0.11)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, W - 2, H - 2)
  ctx.restore()

  // ==================== 2. TOP BAR (FOOTPRINT + SCOPE BADGE) ====================
  ctx.save()
  ctx.fillStyle = '#F5F5F7'
  ctx.font = `600 32px ${DISPLAY_FONT}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText('Footprint', padX, 98)

  const badgeText = focusLabel ? focusLabel : 'ALL-TIME'
  ctx.font = focusLabel ? `500 18px ${DISPLAY_FONT}` : `600 17px ${MONO_FONT}`
  const badgeMetrics = ctx.measureText(badgeText)
  const badgeW = Math.ceil(badgeMetrics.width + 40)
  const badgeH = 40
  const badgeX = W - padX - badgeW
  const badgeY = 98 - badgeH / 2

  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 20)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.075)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.fillStyle = '#E4E4E7'
  ctx.textAlign = 'center'
  ctx.fillText(badgeText, badgeX + badgeW / 2, 99)
  ctx.restore()

  // ==================== 3. HERO VISUAL (LIVE 3D OBSIDIAN EARTH OR ZOOMED VIEWPORT) ====================
  const countryCodes = dataset.visited.countriesMeta.map((c) => c.alpha2)
  const flagLayout = computeAdaptiveFlagLayout(countryCodes)
  const dividerY = 988
  const flagBottomY = 946
  const flagTopY =
    flagLayout.totalHeight > 0 ? flagBottomY - flagLayout.totalHeight : dividerY - 34

  const heroTopBound = 148
  const heroBottomBound = flagTopY - 26
  const availHeroH = heroBottomBound - heroTopBound

  const { globe, cssWidth, cssHeight } = snapshot
  const sphereFitsInView =
    globe.zoom < 3.45 &&
    globe.radius >= 80 &&
    globe.cx - globe.radius >= -10 &&
    globe.cy - globe.radius >= -10 &&
    globe.cx + globe.radius <= cssWidth + 10 &&
    globe.cy + globe.radius <= cssHeight + 10

  if (sphereFitsInView) {
    const globeCx = W / 2
    const globeCy = heroTopBound + availHeroH / 2
    const maxGlobeR = flagLayout.rows.length > 1 ? 280 : 296
    const globeRadius = Math.min(maxGlobeR, Math.floor(availHeroH * 0.415))
    drawSphereHero(ctx, snapshot, globeCx, globeCy, globeRadius, heroTopBound, heroBottomBound)
  } else {
    const frameH = Math.min(676, availHeroH - 20)
    const frameY = heroTopBound + Math.round((availHeroH - frameH) / 2)
    drawFramedMapHero(ctx, snapshot, padX, frameY, contentW, frameH)
  }

  // ==================== 4. ADAPTIVE CIRCULAR VECTOR FLAG RIBBON ====================
  const neededFlagCodes = new Set<string>(['CN', 'JP'])
  for (const row of flagLayout.rows) {
    for (const slot of row) {
      if (slot.kind === 'flag') neededFlagCodes.add(slot.code)
    }
  }
  const flagImgEntries = await Promise.all(
    Array.from(neededFlagCodes).map(async (code) => {
      const img = await rasterizeCircularFlag(code, Math.max(56, flagLayout.diameter || 56))
      return [code, img] as const
    }),
  )
  const flagImageMap = new Map<string, HTMLImageElement>(flagImgEntries)

  if (flagLayout.rows.length > 0) {
    const { diameter, step, ringWidth, rowGap } = flagLayout
    const r = diameter / 2

    flagLayout.rows.forEach((row, rowIdx) => {
      const rowWidth = diameter + (row.length - 1) * step
      const startX = (W - rowWidth) / 2
      const topY = flagTopY + rowIdx * (diameter + rowGap)
      const cy = topY + r

      row.forEach((slot, colIdx) => {
        const cx = startX + colIdx * step + r

        ctx.beginPath()
        ctx.arc(cx, cy, r + ringWidth, 0, Math.PI * 2)
        ctx.fillStyle = '#08090C'
        ctx.fill()

        if (slot.kind === 'flag') {
          const img = flagImageMap.get(slot.code)
          if (img) {
            ctx.save()
            ctx.beginPath()
            ctx.arc(cx, cy, r, 0, Math.PI * 2)
            ctx.clip()
            ctx.drawImage(img, cx - r, cy - r, diameter, diameter)
            ctx.restore()
          }
        } else {
          const discGrad = ctx.createRadialGradient(
            cx - r * 0.25,
            cy - r * 0.25,
            2,
            cx,
            cy,
            r,
          )
          discGrad.addColorStop(0, '#2C2E36')
          discGrad.addColorStop(1, '#16171C')
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, Math.PI * 2)
          ctx.fillStyle = discGrad
          ctx.fill()

          ctx.strokeStyle = 'rgba(244, 243, 238, 0.36)'
          ctx.lineWidth = 1.6
          ctx.stroke()

          ctx.save()
          ctx.fillStyle = '#FFFFFF'
          ctx.font = `600 ${Math.round(diameter * 0.34)}px ${MONO_FONT}`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(`+${slot.count}`, cx, cy + 1)
          ctx.restore()
        }
      })
    })
  }

  // ==================== 5. PASSPORT TELEMETRY FOOTER ====================
  ctx.save()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(padX, dividerY)
  ctx.lineTo(W - padX, dividerY)
  ctx.stroke()
  ctx.restore()

  // Biometric Passport Header (left) + Country count & Date stamp (right)
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#F5F5F7'
  ctx.font = `600 32px ${DISPLAY_FONT}`
  ctx.fillText('MY FOOTPRINT PASSPORT', padX, 1058)

  drawBiometricGlyph(ctx, padX, 1078)
  ctx.fillStyle = '#71717A'
  ctx.font = `500 16px ${MONO_FONT}`
  ctx.fillText('PASSPORT · PLACES · ATLAS', padX + 34, 1092)

  const countryCount = dataset.stats.countries
  const countryLabel = `${countryCount} ${countryCount === 1 ? 'COUNTRY' : 'COUNTRIES'}`
  ctx.textAlign = 'right'
  ctx.fillStyle = '#D4D4D8'
  ctx.font = `600 18px ${MONO_FONT}`
  ctx.fillText(countryLabel, W - padX, 1056)

  ctx.fillStyle = '#52525B'
  ctx.font = `500 16px ${MONO_FONT}`
  ctx.fillText(dateStamp(new Date()), W - padX, 1092)
  ctx.restore()

  // Telemetry Row 1: PLACES | CITIES | COUNTRIES
  const col1X = padX
  const col2X = 472
  const col3X = 824
  const row1LabelY = 1172
  const row1ValueY = 1254

  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  ctx.fillStyle = '#71717A'
  ctx.font = `500 17px ${MONO_FONT}`
  ctx.fillText('PLACES', col1X, row1LabelY)
  ctx.fillText('CITIES', col2X, row1LabelY)
  ctx.fillText('COUNTRIES', col3X, row1LabelY)

  ctx.fillStyle = '#F5F5F7'
  ctx.font = `700 76px ${DISPLAY_FONT}`
  ctx.fillText(dataset.stats.poisLocated.toLocaleString('en-US'), col1X, row1ValueY)
  ctx.fillText(String(dataset.stats.cities), col2X, row1ValueY)
  ctx.fillText(String(dataset.stats.countries), col3X, row1ValueY)
  ctx.restore()

  // Telemetry Row 2: COLLECTIONS (CN / JP Admin-1 progress bars — 暂不含美国)
  const colGap = 56
  const collections = [
    {
      alpha2: 'CN',
      name: '中国',
      sub: 'PROVINCES',
      count: dataset.stats.chinaProvinces,
      total: ADMIN_CATALOG.china.length,
      barColor: '#E4E4E7',
    },
    {
      alpha2: 'JP',
      name: '日本',
      sub: 'PREFECTURES',
      count: dataset.stats.japanPrefectures,
      total: ADMIN_CATALOG.japan.length,
      barColor: '#94A3B8',
    },
  ]
  const cardW = (contentW - colGap * (collections.length - 1)) / collections.length
  const row2TopY = 1344

  collections.forEach((item, idx) => {
    const x = padX + idx * (cardW + colGap)
    const pct = item.total > 0 ? Math.round((item.count / item.total) * 100) : 0
    const flagSize = 24
    const flagImg = flagImageMap.get(item.alpha2)

    if (flagImg) {
      ctx.save()
      ctx.beginPath()
      ctx.arc(x + flagSize / 2, row2TopY + flagSize / 2, flagSize / 2, 0, Math.PI * 2)
      ctx.clip()
      ctx.drawImage(flagImg, x, row2TopY, flagSize, flagSize)
      ctx.restore()
    }

    ctx.save()
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#E4E4E7'
    ctx.font = `500 21px ${DISPLAY_FONT}`
    ctx.fillText(item.name, x + flagSize + 10, row2TopY + flagSize / 2 + 1)

    // Fraction right-aligned: bold visited / muted total
    const denomText = ` / ${item.total}`
    const numText = String(item.count)
    ctx.textAlign = 'right'
    ctx.font = `500 18px ${MONO_FONT}`
    const denomW = ctx.measureText(denomText).width
    ctx.fillStyle = '#71717A'
    ctx.fillText(denomText, x + cardW, row2TopY + flagSize / 2 + 1)

    ctx.fillStyle = '#F5F5F7'
    ctx.font = `600 20px ${MONO_FONT}`
    ctx.fillText(numText, x + cardW - denomW, row2TopY + flagSize / 2 + 1)

    // Progress bar track
    const barY = row2TopY + 42
    const barH = 5
    drawRoundedRectPath(ctx, x, barY, cardW, barH, 2.5)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
    ctx.fill()

    if (item.count > 0) {
      const fillW = Math.max(12, (cardW * Math.max(4, pct)) / 100)
      drawRoundedRectPath(ctx, x, barY, fillW, barH, 2.5)
      ctx.fillStyle = item.barColor
      ctx.fill()
    }

    // Monospace sub-label
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#71717A'
    ctx.font = `500 13px ${MONO_FONT}`
    ctx.fillText(`${item.sub} · ${pct}%`, x, barY + 28)
    ctx.restore()
  })

  // ==================== 6. BOTTOM SIGNATURE BAR ====================
  ctx.save()
  const footY = 1528
  const swatches = ['#E4E4E7', '#94A3B8']
  swatches.forEach((hex, idx) => {
    drawRoundedRectPath(ctx, padX + idx * 24, footY - 4, 18, 4, 2)
    ctx.fillStyle = hex
    ctx.globalAlpha = 0.8
    ctx.fill()
  })
  ctx.globalAlpha = 1

  ctx.fillStyle = '#52525B'
  ctx.font = `500 15px ${MONO_FONT}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText('FOOTPRINT', W - padX, footY - 2)
  ctx.restore()

  return canvas
}

export async function renderFootprintPosterBlob(
  input: FootprintPosterInput,
): Promise<{ blob: Blob; dataUrl: string }> {
  const canvas = await renderFootprintPosterCanvas(input)
  const dataUrl = canvas.toDataURL('image/png')
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b)
      else reject(new Error('Failed to encode PNG'))
    }, 'image/png')
  })
  return { blob, dataUrl }
}

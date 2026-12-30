import atlasCss from '../components/atlas2dMap.css?inline'

const SVG_NS = 'http://www.w3.org/2000/svg'
const REFERENCE_WIDTH = 1600
const PIXEL_RATIO = 2

function dateStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to decode 2D map SVG'))
    img.src = url
  })
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export interface SaveAtlas2DOptions {
  svg: SVGSVGElement
  fileSlug: string
  title: string
  subtitle: string
}

/**
 * 将当前 2D 打卡地图导出为 3200px 宽超清黑曜石 PNG（完整全图、自动重置缩放、含附图、不含悬停态）。
 */
export async function saveAtlas2DPng({
  svg,
  fileSlug,
  title,
  subtitle,
}: SaveAtlas2DOptions): Promise<void> {
  const { width: viewWidth, height: viewHeight } = svg.viewBox.baseVal
  const pixelWidth = REFERENCE_WIDTH * PIXEL_RATIO
  const pixelHeight = Math.round((pixelWidth * viewHeight) / viewWidth)

  const clone = svg.cloneNode(true) as SVGSVGElement
  const unitsPerPx = viewWidth / REFERENCE_WIDTH
  const originals = svg.querySelectorAll<SVGElement>('[vector-effect]')
  clone.querySelectorAll<SVGElement>('[vector-effect]').forEach((copy, index) => {
    const strokeWidth = Number.parseFloat(getComputedStyle(originals[index]).strokeWidth)
    copy.removeAttribute('vector-effect')
    if (Number.isFinite(strokeWidth)) {
      copy.style.setProperty('stroke-width', `${strokeWidth * unitsPerPx}px`)
    }
  })

  clone.querySelectorAll('.atlas-hover-outline').forEach((el) => el.remove())
  clone.querySelector('.atlas-2d__viewport')?.removeAttribute('transform')
  clone.removeAttribute('class')
  clone.setAttribute('width', String(pixelWidth))
  clone.setAttribute('height', String(pixelHeight))

  const style = document.createElementNS(SVG_NS, 'style')
  style.textContent = atlasCss
  clone.prepend(style)

  const svgBlob = new Blob([new XMLSerializer().serializeToString(clone)], {
    type: 'image/svg+xml;charset=utf-8',
  })
  const svgUrl = URL.createObjectURL(svgBlob)
  try {
    const image = await loadImage(svgUrl)
    const canvas = document.createElement('canvas')
    canvas.width = pixelWidth
    canvas.height = pixelHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not supported')

    ctx.fillStyle = '#060b14'
    ctx.fillRect(0, 0, pixelWidth, pixelHeight)
    ctx.drawImage(image, 0, 0, pixelWidth, pixelHeight)

    // 左下角与右下角极简制图署名
    const pad = 64
    ctx.textBaseline = 'bottom'
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(250, 247, 240, 0.94)'
    ctx.font =
      '600 34px "Space Grotesk", "SF Pro Display", -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif'
    ctx.fillText(title, pad, pixelHeight - pad - 34)

    ctx.fillStyle = 'rgba(200, 193, 178, 0.78)'
    ctx.font = '500 23px "JetBrains Mono", "SF Mono", ui-monospace, Menlo, "PingFang SC", monospace'
    ctx.fillText(subtitle, pad, pixelHeight - pad)

    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(245, 201, 123, 0.72)'
    ctx.font = '500 21px "JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace'
    ctx.fillText(`FOOTPRINT · ${dateStamp(new Date())}`, pixelWidth - pad, pixelHeight - pad)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))), 'image/png')
    })
    downloadBlob(blob, `footprint-${fileSlug}-${dateStamp(new Date())}.png`)
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

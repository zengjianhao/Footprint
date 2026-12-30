import type { FeatureCollection, Point } from 'geojson'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { Ref } from 'react'
import { CircularFlag } from '../components/CircularFlag'
import type {
  AdminRegionItem,
  CountryVisitedMeta,
  FootprintCity,
  FootprintDataset,
  FootprintPoi,
} from '../data/footprints'
import { computeProjectedGlobe, renderGlobeAtmosphere } from './globeAtmosphere'
import type { ProjectedGlobeMetrics } from './globeAtmosphere'
import {
  LOCAL_COUNTRY_LABELS,
  loadAdminBorders,
  loadAdminPolygons,
  loadLocalCountries50m,
} from './localGlobeData'
import { buildStarMapStyle } from './starMapStyle'
import './starMap.css'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

export interface StarMapSnapshot {
  canvas: HTMLCanvasElement
  cssWidth: number
  cssHeight: number
  globe: ProjectedGlobeMetrics
}

export interface StarMapHandle {
  flyToCity: (city: FootprintCity) => void
  flyToRegion: (region: AdminRegionItem) => void
  flyToCountry: (country: CountryVisitedMeta) => void
  resetOverview: () => void
  captureSnapshot: () => Promise<StarMapSnapshot | null>
}

interface StarMapProps {
  ref?: Ref<StarMapHandle>
  dataset: FootprintDataset
  focusedRegionKey: string | null
  leftInset: number
  onActiveCityChange?: (cityId: string | null) => void
}

interface HoverState {
  poi: FootprintPoi
  x: number
  y: number
}

/** 预先转为弧度缓存，供 3D 球面边缘国名裁剪零开销运行 */
const COUNTRY_LABEL_RADS: ReadonlyArray<{
  name: string
  hasAdmin: boolean
  lngRad: number
  sinLat: number
  cosLat: number
}> = LOCAL_COUNTRY_LABELS.features.map((f) => {
  const [lng, lat] = f.geometry.coordinates
  const rad = Math.PI / 180
  return {
    name: String(f.properties?.name ?? ''),
    hasAdmin: Boolean(f.properties?.hasAdmin),
    lngRad: lng * rad,
    sinLat: Math.sin(lat * rad),
    cosLat: Math.cos(lat * rad),
  }
})

const DEFAULT_CENTER: [number, number] = [115.5, 32.0]
const DEFAULT_ZOOM = 2.48

const COUNTRY_CAMERA_FALLBACK: Readonly<Record<string, { center: [number, number]; zoom: number }>> =
  {
    '156': { center: [106.5, 34.5], zoom: 3.4 },
    '392': { center: [137.5, 37.5], zoom: 4.5 },
    '840': { center: [-98.5, 39.2], zoom: 3.4 },
    '764': { center: [101.0, 14.5], zoom: 4.8 },
    '458': { center: [103.5, 4.2], zoom: 5.0 },
    '036': { center: [134.5, -26.0], zoom: 3.4 },
    '268': { center: [43.5, 42.1], zoom: 6.2 },
    '250': { center: [2.4, 46.6], zoom: 5.0 },
    '380': { center: [12.6, 42.5], zoom: 5.0 },
  }

const NUMERIC_TO_ALPHA2: Readonly<Record<string, string>> = {
  '156': 'CN',
  '344': 'CN',
  '446': 'CN',
  '158': 'CN',
  '392': 'JP',
  '764': 'TH',
  '840': 'US',
  '458': 'MY',
  '036': 'AU',
  '268': 'GE',
  '250': 'FR',
  '380': 'IT',
  '826': 'GB',
  '410': 'KR',
  '702': 'SG',
}

function formatAxisCoord(value: number, posHem: string, negHem: string, digits = 2): string {
  const hem = value >= 0 ? posHem : negHem
  return `${Math.abs(value).toFixed(digits)}°${hem}`
}

function formatOrbitalAlt(zoom: number): string {
  const altKm = Math.round(32000 / 2 ** zoom)
  if (altKm >= 1000) return `${(altKm / 1000).toFixed(1)}K KM`
  return `${Math.max(1, altKm)} KM`
}

function computeInitialView(pois: FootprintPoi[]): {
  center: [number, number]
  zoom: number
} {
  if (pois.length === 0) return { center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM }
  const lngs = pois.map((p) => p.lng).sort((a, b) => a - b)
  const lats = pois.map((p) => p.lat).sort((a, b) => a - b)
  const lo = Math.floor(pois.length * 0.02)
  const hi = Math.max(lo, Math.ceil(pois.length * 0.98) - 1)
  const centerLng = (lngs[lo] + lngs[hi]) / 2
  const centerLat = (lats[lo] + lats[hi]) / 2
  const span = Math.max(lngs[hi] - lngs[lo], lats[hi] - lats[lo])

  const zoom = span > 60 ? 2.25 : DEFAULT_ZOOM
  return { center: [centerLng, centerLat], zoom }
}

/** 计算城市核心视窗（过滤 1~2 个超远郊区点，避免拉得过远看不到城区大字） */
function computeCityCoreBounds(
  pois: readonly FootprintPoi[],
  city: FootprintCity,
): [[number, number], [number, number]] | null {
  const cityPois = pois.filter((p) => p.cityId === city.id)
  if (cityPois.length >= 12) {
    const lngs = cityPois.map((p) => p.lng).sort((a, b) => a - b)
    const lats = cityPois.map((p) => p.lat).sort((a, b) => a - b)
    const lo = Math.floor(cityPois.length * 0.05)
    const hi = Math.max(lo, Math.ceil(cityPois.length * 0.95) - 1)
    if (lngs[hi] - lngs[lo] > 0.015 || lats[hi] - lats[lo] > 0.015) {
      return [
        [lngs[lo], lats[lo]],
        [lngs[hi], lats[hi]],
      ]
    }
  }
  if (!city.bounds) return null
  return [
    [city.bounds[0], city.bounds[1]],
    [city.bounds[2], city.bounds[3]],
  ]
}

export function StarMap({
  ref,
  dataset,
  focusedRegionKey,
  leftInset,
  onActiveCityChange,
}: StarMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const atmosphereRef = useRef<HTMLCanvasElement>(null)
  const telemetryRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const leftInsetRef = useRef(leftInset)
  leftInsetRef.current = leftInset

  const [styleReady, setStyleReady] = useState(false)
  const [selectedPoi, setSelectedPoi] = useState<FootprintPoi | null>(null)
  const [hovered, setHovered] = useState<HoverState | null>(null)

  const poiById = useMemo(
    () => new Map(dataset.pois.map((poi) => [poi.id, poi])),
    [dataset.pois],
  )
  const poiByIdRef = useRef(poiById)
  poiByIdRef.current = poiById

  const cityById = useMemo(
    () => new Map(dataset.cities.map((c) => [c.id, c])),
    [dataset.cities],
  )

  const poiGeoJson = useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: dataset.pois.map((poi) => ({
        type: 'Feature',
        id: poi.id,
        geometry: {
          type: 'Point',
          coordinates: [poi.lng, poi.lat],
        },
        properties: {
          id: poi.id,
          name: poi.name,
          cityId: poi.cityId ?? '',
          cityName: poi.cityName,
          country: poi.country,
        },
      })),
    }),
    [dataset.pois],
  )

  const basePadding = useCallback(
    () => ({ top: 0, bottom: 0, left: leftInsetRef.current, right: 0 }),
    [],
  )

  const resetOverview = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    onActiveCityChange?.(null)
    setSelectedPoi(null)
    const initial = computeInitialView(dataset.pois)
    map.flyTo({
      center: initial.center,
      zoom: initial.zoom,
      padding: basePadding(),
      duration: 720,
    })
  }, [basePadding, dataset.pois, onActiveCityChange])

  const flyToCity = useCallback(
    (city: FootprintCity) => {
      const map = mapRef.current
      if (!map) return
      onActiveCityChange?.(city.id)
      setSelectedPoi(null)

      const bounds = computeCityCoreBounds(dataset.pois, city)
      if (bounds) {
        const [[w, s], [e, n]] = bounds
        const isSingleSpot = Math.abs(e - w) < 0.008 && Math.abs(n - s) < 0.008
        if (isSingleSpot) {
          map.flyTo({
            center: [(w + e) / 2, (s + n) / 2],
            zoom: 12.4,
            padding: basePadding(),
            duration: 900,
          })
        } else {
          map.fitBounds(bounds, {
            padding: { top: 72, bottom: 96, left: leftInsetRef.current + 64, right: 64 },
            maxZoom: 13.2,
            duration: 900,
          })
        }
      } else if (city.center) {
        map.flyTo({
          center: city.center,
          zoom: 10.8,
          padding: basePadding(),
          duration: 900,
        })
      }
    },
    [basePadding, dataset.pois, onActiveCityChange],
  )

  const flyToRegion = useCallback(
    (region: AdminRegionItem) => {
      const map = mapRef.current
      if (!map) return
      onActiveCityChange?.(null)
      setSelectedPoi(null)
      const [w, s, e, n] = region.bounds
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        {
          padding: { top: 88, bottom: 88, left: leftInsetRef.current + 72, right: 72 },
          maxZoom: 7.2,
          duration: 820,
        },
      )
    },
    [onActiveCityChange],
  )

  const flyToCountry = useCallback(
    (country: CountryVisitedMeta) => {
      const map = mapRef.current
      if (!map) return
      onActiveCityChange?.(null)
      setSelectedPoi(null)
      const preset = COUNTRY_CAMERA_FALLBACK[country.key]
      if (preset) {
        map.flyTo({
          center: preset.center,
          zoom: preset.zoom,
          padding: basePadding(),
          duration: 820,
        })
        return
      }
      const matchCity = dataset.cities.find(
        (c) => c.countryKey === country.key || c.country === country.name,
      )
      if (matchCity?.center) {
        map.flyTo({
          center: matchCity.center,
          zoom: 5.2,
          padding: basePadding(),
          duration: 820,
        })
      }
    },
    [basePadding, dataset.cities, onActiveCityChange],
  )

  const captureSnapshot = useCallback(async (): Promise<StarMapSnapshot | null> => {
    const map = mapRef.current
    const el = containerRef.current
    if (!map || !el) return null
    const cssWidth = el.clientWidth
    const cssHeight = el.clientHeight
    if (cssWidth <= 0 || cssHeight <= 0) return null

    const globe = computeProjectedGlobe(map, cssHeight)
    const canvas = await new Promise<HTMLCanvasElement>((resolve, reject) => {
      map.once('render', () => {
        try {
          const srcCanvas = map.getCanvas()
          const out = document.createElement('canvas')
          out.width = srcCanvas.width
          out.height = srcCanvas.height
          const ctx = out.getContext('2d')
          if (!ctx) throw new Error('Canvas 2D is not supported')
          ctx.drawImage(srcCanvas, 0, 0, out.width, out.height)
          resolve(out)
        } catch (err) {
          reject(err)
        }
      })
      map.triggerRepaint()
    })

    return { canvas, cssWidth, cssHeight, globe }
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      flyToCity,
      flyToRegion,
      flyToCountry,
      resetOverview,
      captureSnapshot,
    }),
    [captureSnapshot, flyToCity, flyToCountry, flyToRegion, resetOverview],
  )

  // 初始化极速纯 3D 黑曜石地球
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const initial = computeInitialView(dataset.pois)
    const map = new maplibregl.Map({
      container: el,
      style: buildStarMapStyle(poiGeoJson),
      center: initial.center,
      zoom: initial.zoom,
      minZoom: 1.35,
      maxZoom: 17.5,
      maxPitch: 0,
      attributionControl: false,
      pitchWithRotate: false,
      dragRotate: false,
      localIdeographFontFamily:
        "'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
      canvasContextAttributes: {
        antialias: true,
        preserveDrawingBuffer: false,
      },
    })

    if (leftInsetRef.current > 0) {
      map.setPadding({ top: 0, bottom: 0, left: leftInsetRef.current, right: 0 })
    }

    map.touchZoomRotate.disableRotation()
    map.touchPitch.disable()
    map.keyboard.disableRotation()
    map.scrollZoom.disable()
    map.scrollZoom.enable({ around: 'center' })
    mapRef.current = map

    let cancelled = false
    let lastLabelFilterKey = ''
    let lastLabelSyncTs = 0

    const syncTelemetry = () => {
      const node = telemetryRef.current
      if (!node) return
      const c = map.getCenter()
      const z = map.getZoom()
      node.textContent = `${formatAxisCoord(c.lat, 'N', 'S')} · ${formatAxisCoord(c.lng, 'E', 'W')} · ALT ${formatOrbitalAlt(z)}`
    }

    // 3D 球面视角下过滤掉贴近地平线边缘的国名，彻底杜绝文字悬出 1px 球体玻璃环穿帮
    const syncHorizonCountryLabels = (force = false) => {
      if (!map.getLayer('local-country-labels')) return
      const now = performance.now()
      if (!force && now - lastLabelSyncTs < 90) return
      lastLabelSyncTs = now

      const h = el.clientHeight
      if (h <= 0) return
      const { rOverD, zoom, lng, lat } = computeProjectedGlobe(map, h)

      if (zoom >= 3.4) {
        if (lastLabelFilterKey !== '__ALL__') {
          lastLabelFilterKey = '__ALL__'
          map.setFilter('local-country-labels', [
            'all',
            ['!=', ['get', 'hasAdmin'], true],
            ['!=', ['get', 'name'], '日本'],
          ])
          if (map.getLayer('local-country-labels-major')) {
            map.setFilter('local-country-labels-major', ['==', ['get', 'hasAdmin'], true])
          }
          if (map.getLayer('local-country-labels-jp')) {
            map.setFilter('local-country-labels-jp', ['==', ['get', 'name'], '日本'])
          }
        }
        return
      }

      const minCos = Math.min(0.72, rOverD + 0.38)
      const rad = Math.PI / 180
      const cLng = lng * rad
      const sinCLat = Math.sin(lat * rad)
      const cosCLat = Math.cos(lat * rad)

      const visibleRegular: string[] = []
      const visibleMajor: string[] = []
      let showJapan = false

      for (let i = 0; i < COUNTRY_LABEL_RADS.length; i += 1) {
        const item = COUNTRY_LABEL_RADS[i]
        const cosTheta = item.sinLat * sinCLat + item.cosLat * cosCLat * Math.cos(item.lngRad - cLng)
        if (cosTheta < minCos) continue
        if (item.hasAdmin) {
          visibleMajor.push(item.name)
        } else if (item.name === '日本') {
          showJapan = true
        } else {
          visibleRegular.push(item.name)
        }
      }

      const key = `${visibleRegular.join(',')}|${visibleMajor.join(',')}|${showJapan ? 1 : 0}`
      if (key === lastLabelFilterKey) return
      lastLabelFilterKey = key

      map.setFilter(
        'local-country-labels',
        visibleRegular.length > 0
          ? ['in', ['get', 'name'], ['literal', visibleRegular]]
          : ['==', ['get', 'name'], '__none__'],
      )
      if (map.getLayer('local-country-labels-major')) {
        map.setFilter(
          'local-country-labels-major',
          visibleMajor.length > 0
            ? ['in', ['get', 'name'], ['literal', visibleMajor]]
            : ['==', ['get', 'name'], '__none__'],
        )
      }
      if (map.getLayer('local-country-labels-jp')) {
        map.setFilter(
          'local-country-labels-jp',
          showJapan ? ['==', ['get', 'name'], '日本'] : ['==', ['get', 'name'], '__none__'],
        )
      }
    }

    const syncAtmosphere = () => {
      const overlay = atmosphereRef.current
      if (!overlay) return
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const pw = Math.round(w * dpr)
      const ph = Math.round(h * dpr)
      if (overlay.width !== pw || overlay.height !== ph) {
        overlay.width = pw
        overlay.height = ph
      }
      const ctx = overlay.getContext('2d')
      if (!ctx) return
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      renderGlobeAtmosphere(ctx, map, w, h)
    }

    const ro = new ResizeObserver(() => {
      if (cancelled) return
      map.resize()
      syncAtmosphere()
      syncHorizonCountryLabels(true)
      syncTelemetry()
    })
    ro.observe(el)

    map.on('render', syncAtmosphere)
    map.on('resize', syncAtmosphere)
    map.on('move', () => {
      syncHorizonCountryLabels(false)
      syncTelemetry()
    })
    map.on('moveend', () => {
      syncHorizonCountryLabels(true)
      syncTelemetry()
    })

    map.on('style.load', () => {
      setStyleReady(true)
      syncAtmosphere()
      syncHorizonCountryLabels(true)
      syncTelemetry()

      map.on('mouseenter', 'poi-dots', () => {
        map.getCanvas().style.cursor = 'pointer'
      })
      map.on('mouseleave', 'poi-dots', () => {
        map.getCanvas().style.cursor = ''
        setHovered(null)
      })
      map.on('mousemove', 'poi-dots', (e) => {
        const feat = e.features?.[0]
        const id = feat?.properties?.id as string | undefined
        const poi = id ? poiByIdRef.current.get(id) : undefined
        if (!poi) {
          setHovered(null)
          return
        }
        setHovered({ poi, x: e.point.x, y: e.point.y })
      })
      map.on('click', 'poi-dots', (e) => {
        const feat = e.features?.[0]
        const id = feat?.properties?.id as string | undefined
        const poi = id ? poiByIdRef.current.get(id) : undefined
        if (poi) {
          setSelectedPoi(poi)
          if (poi.cityId) onActiveCityChange?.(poi.cityId)
        }
      })

      map.on('click', (e) => {
        if (!map.getLayer('poi-dots')) return
        const hit = map.queryRenderedFeatures(e.point, { layers: ['poi-dots'] })
        if (hit.length === 0) setSelectedPoi(null)
      })

      // 后台并行升级 50m 高清海岸线、省/都道府县边界与悬停高亮面（零阻塞首屏）
      void loadLocalCountries50m().then((hiRes) => {
        if (cancelled || !mapRef.current) return
        const src = mapRef.current.getSource('local-countries') as
          | maplibregl.GeoJSONSource
          | undefined
        src?.setData(hiRes)
      })
      void loadAdminBorders().then((borders) => {
        if (cancelled || !mapRef.current) return
        const src = mapRef.current.getSource('local-admin-borders') as
          | maplibregl.GeoJSONSource
          | undefined
        src?.setData(borders)
      })
      void loadAdminPolygons().then((polygons) => {
        if (cancelled || !mapRef.current) return
        const src = mapRef.current.getSource('local-admin-polygons') as
          | maplibregl.GeoJSONSource
          | undefined
        src?.setData(polygons)
      })
    })

    return () => {
      cancelled = true
      ro.disconnect()
      setStyleReady(false)
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 侧栏展开/收起时平滑重新居中 3D 地球
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleReady) return
    map.easeTo({
      padding: { top: 0, bottom: 0, left: leftInset, right: 0 },
      duration: 340,
    })
  }, [leftInset, styleReady])

  // 同步全部足迹点
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleReady) return
    const poiSrc = map.getSource('pois') as maplibregl.GeoJSONSource | undefined
    poiSrc?.setData(poiGeoJson)
  }, [poiGeoJson, styleReady])

  // 同步左侧面板悬停/选中的行政区柔和描边
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleReady) return
    const filter: maplibregl.FilterSpecification = [
      '==',
      ['get', 'key'],
      focusedRegionKey ?? '__none__',
    ]
    if (map.getLayer('local-hover-admin-fill')) map.setFilter('local-hover-admin-fill', filter)
    if (map.getLayer('local-hover-admin-line')) map.setFilter('local-hover-admin-line', filter)
  }, [focusedRegionKey, styleReady])

  // 同步选中点位态 filter
  useEffect(() => {
    const map = mapRef.current
    if (!map || !styleReady) return
    const selectedFilter: maplibregl.FilterSpecification = [
      '==',
      ['get', 'id'],
      selectedPoi?.id ?? '',
    ]
    if (map.getLayer('poi-selected-halo')) map.setFilter('poi-selected-halo', selectedFilter)
    if (map.getLayer('poi-selected-ring')) map.setFilter('poi-selected-ring', selectedFilter)
    if (map.getLayer('poi-selected-dot')) map.setFilter('poi-selected-dot', selectedFilter)
  }, [selectedPoi, styleReady])

  useEffect(() => {
    if (!selectedPoi) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPoi(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedPoi])

  const selectedAlpha2 = useMemo(() => {
    if (!selectedPoi) return ''
    if (selectedPoi.cityId) {
      const city = cityById.get(selectedPoi.cityId)
      if (city?.countryAlpha2) return city.countryAlpha2
    }
    if (selectedPoi.countryKey && NUMERIC_TO_ALPHA2[selectedPoi.countryKey]) {
      return NUMERIC_TO_ALPHA2[selectedPoi.countryKey]
    }
    return ''
  }, [cityById, selectedPoi])

  return (
    <div className="star-map">
      <div ref={containerRef} className="star-map__canvas" aria-label="Footprint map" />
      <canvas ref={atmosphereRef} className="star-map__atmosphere" aria-hidden="true" />

      <div ref={telemetryRef} className="star-telemetry" aria-hidden="true" />

      {hovered && hovered.poi.id !== selectedPoi?.id && (
        <div
          className="star-tooltip"
          style={{ transform: `translate(${hovered.x + 14}px, ${hovered.y - 12}px)` }}
          role="status"
        >
          <span className="star-tooltip__dot" aria-hidden="true" />
          <div className="star-tooltip__body">
            <div className="star-tooltip__name">{hovered.poi.name}</div>
            {(hovered.poi.cityName || hovered.poi.country) && (
              <div className="star-tooltip__meta">
                {[hovered.poi.country, hovered.poi.cityName].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedPoi && (
        <aside className="star-card" aria-label="Place details">
          <div className="star-card__head">
            <div className="star-card__title-wrap">
              {selectedAlpha2 ? (
                <CircularFlag
                  countryCode={selectedAlpha2}
                  size={20}
                  title={selectedPoi.country || selectedAlpha2}
                />
              ) : (
                <span className="star-card__glyph" aria-hidden="true" />
              )}
              <div className="star-card__heading">
                <h2 className="star-card__title">{selectedPoi.name}</h2>
                <div className="star-card__place">
                  {[selectedPoi.country, selectedPoi.cityName].filter(Boolean).join(' · ') ||
                    'Uncategorized'}
                </div>
              </div>
            </div>
            <button
              type="button"
              className="star-card__close"
              onClick={() => setSelectedPoi(null)}
              aria-label="Close"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M4 4l8 8M12 4l-8 8"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          <div className="star-card__stamp">
            <span className="star-card__coords">
              {formatAxisCoord(selectedPoi.lat, 'N', 'S', 4)} ·{' '}
              {formatAxisCoord(selectedPoi.lng, 'E', 'W', 4)}
            </span>
            {selectedAlpha2 && <span className="star-card__iso">{selectedAlpha2}</span>}
          </div>
        </aside>
      )}

      <div className="star-dock" aria-label="Map zoom controls">
        <div className="star-controls" role="group" aria-label="Map zoom controls">
          <button
            type="button"
            className="star-controls__btn star-controls__btn--reset"
            onClick={resetOverview}
            aria-label="Reset view"
            title="Reset view"
          >
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="5.2" stroke="currentColor" strokeWidth="1.35" />
              <circle cx="8" cy="8" r="1.6" fill="currentColor" />
            </svg>
          </button>
          <button
            type="button"
            className="star-controls__btn"
            onClick={() => mapRef.current?.zoomIn({ duration: 240 })}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 3.2v9.6M3.2 8h9.6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className="star-controls__btn"
            onClick={() => mapRef.current?.zoomOut({ duration: 240 })}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M3.2 8h9.6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </div>

      <div className="star-attribution">
        <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        · ©{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OSM
        </a>
      </div>
    </div>
  )
}

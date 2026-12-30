import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Atlas2DMap } from './components/Atlas2DMap'
import { FootprintSidebar } from './components/FootprintSidebar'
import { PassportExportModal } from './components/PassportExportModal'
import type { Atlas2DScope } from './data/atlas2d'
import { ADMIN_CATALOG, EMPTY_FOOTPRINTS, useFootprints } from './data/footprints'
import type { AdminRegionItem, CountryVisitedMeta, FootprintCity } from './data/footprints'
import { StarMap } from './map/StarMap'
import type { StarMapHandle, StarMapSnapshot } from './map/StarMap'

const ALL_ADMIN_REGIONS: readonly AdminRegionItem[] = [
  ...ADMIN_CATALOG.china,
  ...ADMIN_CATALOG.japan,
]

const DESKTOP_RAIL_INSET = 348

function isDesktopViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth > 820
}

function App() {
  const footprintsState = useFootprints()
  const dataset = footprintsState.status === 'ready' ? footprintsState.value : EMPTY_FOOTPRINTS

  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => !isDesktopViewport())
  const [desktop, setDesktop] = useState(() => isDesktopViewport())
  const [activeAtlasScope, setActiveAtlasScope] = useState<Atlas2DScope | null>(null)
  const [activeCityId, setActiveCityId] = useState<string | null>(null)
  const [activeRegionKey, setActiveRegionKey] = useState<string | null>(null)
  const [hoveredRegionKey, setHoveredRegionKey] = useState<string | null>(null)
  const [exportModalOpen, setExportModalOpen] = useState(false)
  const [exportSnapshot, setExportSnapshot] = useState<StarMapSnapshot | null>(null)

  const starMapRef = useRef<StarMapHandle>(null)

  useEffect(() => {
    const onResize = () => setDesktop(isDesktopViewport())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const leftInset = desktop && !sidebarCollapsed ? DESKTOP_RAIL_INSET : 0

  const activeCity = useMemo(
    () => (activeCityId ? (dataset.cities.find((c) => c.id === activeCityId) ?? null) : null),
    [activeCityId, dataset.cities],
  )

  const activeRegion = useMemo(
    () =>
      activeRegionKey
        ? (ALL_ADMIN_REGIONS.find((r) => r.key === activeRegionKey) ?? null)
        : null,
    [activeRegionKey],
  )

  const collapseOnMobile = useCallback(() => {
    if (window.innerWidth <= 820) setSidebarCollapsed(true)
  }, [])

  // 点同一地图图标再次点击即切回 3D 地球；点另一地图图标则直接切换对应 2D 图
  const handleToggleAtlas = useCallback(
    (scope: Atlas2DScope) => {
      setActiveAtlasScope((prev) => (prev === scope ? null : scope))
      collapseOnMobile()
    },
    [collapseOnMobile],
  )

  const handleCloseAtlas = useCallback(() => {
    setActiveAtlasScope(null)
  }, [])

  const handleSelectCity = useCallback(
    (city: FootprintCity) => {
      if (activeCityId === city.id && activeAtlasScope === null) {
        setActiveCityId(null)
        return
      }
      setActiveAtlasScope(null)
      setActiveCityId(city.id)
      setActiveRegionKey(null)
      starMapRef.current?.flyToCity(city)
      collapseOnMobile()
    },
    [activeAtlasScope, activeCityId, collapseOnMobile],
  )

  const handleSelectRegion = useCallback(
    (region: AdminRegionItem) => {
      if (activeRegionKey === region.key) {
        setActiveRegionKey(null)
        setHoveredRegionKey(null)
        return
      }
      setActiveCityId(null)
      setActiveRegionKey(region.key)

      if (activeAtlasScope === null) {
        starMapRef.current?.flyToRegion(region)
      } else if (region.key.startsWith('CN-')) {
        setActiveAtlasScope('china')
      } else if (region.key.startsWith('JP-')) {
        setActiveAtlasScope('japan')
      }
      collapseOnMobile()
    },
    [activeAtlasScope, activeRegionKey, collapseOnMobile],
  )

  const handleSelectCountry = useCallback(
    (country: CountryVisitedMeta) => {
      setActiveCityId(null)
      setActiveRegionKey(null)
      if (activeAtlasScope === null) {
        starMapRef.current?.flyToCountry(country)
      } else if (country.alpha2 === 'CN') {
        setActiveAtlasScope('china')
      } else if (country.alpha2 === 'JP') {
        setActiveAtlasScope('japan')
      } else {
        setActiveAtlasScope('world')
      }
      collapseOnMobile()
    },
    [activeAtlasScope, collapseOnMobile],
  )

  const handleResetOverview = useCallback(() => {
    setActiveAtlasScope(null)
    setActiveCityId(null)
    setActiveRegionKey(null)
    setHoveredRegionKey(null)
    starMapRef.current?.resetOverview()
  }, [])

  const handleOpenExport = useCallback(async () => {
    setExportModalOpen(true)
    setExportSnapshot(null)
    try {
      const snap = await starMapRef.current?.captureSnapshot()
      if (snap) setExportSnapshot(snap)
    } catch (error) {
      console.error(error)
    }
  }, [])

  const handleCloseExport = useCallback(() => {
    setExportModalOpen(false)
    setExportSnapshot(null)
  }, [])

  // Escape 关闭 2D 地图或选中态；[ 键切换纯净全屏地球模式
  useEffect(() => {
    if (exportModalOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === '[' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setSidebarCollapsed((v) => !v)
        return
      }
      if (e.key !== 'Escape') return
      if (activeAtlasScope !== null) {
        setActiveAtlasScope(null)
      } else if (activeCityId || activeRegionKey) {
        setActiveCityId(null)
        setActiveRegionKey(null)
        setHoveredRegionKey(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeAtlasScope, activeCityId, activeRegionKey, exportModalOpen])

  const focusedRegionKey = hoveredRegionKey ?? activeRegionKey
  const focusLabel = activeCity?.name ?? activeRegion?.name

  return (
    <div className={`app ${sidebarCollapsed ? 'is-sidebar-collapsed' : ''}`}>
      <main className="map-stage">
        <div
          className={`stage-layer stage-layer--globe ${activeAtlasScope !== null ? 'is-dimmed' : ''}`}
        >
          <StarMap
            ref={starMapRef}
            dataset={dataset}
            focusedRegionKey={focusedRegionKey}
            leftInset={leftInset}
            onActiveCityChange={setActiveCityId}
          />
        </div>

        {activeAtlasScope !== null && (
          <div className="stage-layer stage-layer--atlas">
            <Atlas2DMap
              scope={activeAtlasScope}
              dataset={dataset}
              focusedRegionKey={focusedRegionKey}
              onClose={handleCloseAtlas}
            />
          </div>
        )}
      </main>

      <FootprintSidebar
        dataset={dataset}
        collapsed={sidebarCollapsed}
        onCollapsedChange={setSidebarCollapsed}
        activeAtlasScope={activeAtlasScope}
        activeCityId={activeCityId}
        activeRegionKey={activeRegionKey}
        onOpenExport={handleOpenExport}
        onOpenAtlas={handleToggleAtlas}
        onSelectCity={handleSelectCity}
        onSelectRegion={handleSelectRegion}
        onSelectCountry={handleSelectCountry}
        onHoverRegion={setHoveredRegionKey}
        onResetOverview={handleResetOverview}
      />

      <PassportExportModal
        isOpen={exportModalOpen}
        snapshot={exportSnapshot}
        dataset={dataset}
        focusLabel={focusLabel}
        onClose={handleCloseExport}
      />
    </div>
  )
}

export default App

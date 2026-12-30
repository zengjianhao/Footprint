import { select } from 'd3-selection'
import { zoom, zoomIdentity } from 'd3-zoom'
import type { D3ZoomEvent, ZoomBehavior } from 'd3-zoom'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { loadAtlas2D } from '../data/atlas2d'
import type { Atlas2DScope } from '../data/atlas2d'
import { ADMIN_CATALOG } from '../data/footprints'
import type { FootprintDataset } from '../data/footprints'
import type { InsetModel, MapModel, MapUnit } from '../geo/types'
import { saveAtlas2DPng } from '../map/saveAtlas2DPng'
import './atlas2dMap.css'

interface Atlas2DMapProps {
  scope: Atlas2DScope
  dataset: FootprintDataset
  focusedRegionKey: string | null
  onClose: () => void
}

interface LoadedState {
  scope: Atlas2DScope
  model: MapModel | null
  error: string | null
}

interface TooltipPos {
  x: number
  y: number
}

const SCOPE_META: Readonly<
  Record<Atlas2DScope, { kicker: string; title: string; maxScale: number }>
> = {
  world: { kicker: 'WORLD', title: 'World Atlas', maxScale: 14 },
  china: { kicker: 'CHINA', title: 'China Atlas', maxScale: 12 },
  japan: { kicker: 'JAPAN', title: 'Japan Atlas', maxScale: 12 },
}

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm
}

function unitKeyOf(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  return target.closest('[data-unit-key]')?.getAttribute('data-unit-key') ?? null
}

interface UnitPathsProps {
  units: readonly MapUnit[]
  visitedIds: ReadonlySet<string>
  focusedProvinceRaw: string | null
  focusedUnitKey: string | null
}

const UnitPaths = memo(function UnitPaths({
  units,
  visitedIds,
  focusedProvinceRaw,
  focusedUnitKey,
}: UnitPathsProps) {
  return (
    <g className="atlas-units">
      {units.map((unit) => {
        const isVisited = visitedIds.has(unit.key)
        const isFocused =
          (focusedUnitKey !== null && unit.key === focusedUnitKey) ||
          (focusedProvinceRaw !== null && unit.province === focusedProvinceRaw)
        const cls = `atlas-unit${isVisited ? ' is-visited' : ''}${isFocused ? ' is-focused' : ''}`
        return <path key={unit.key} d={unit.d} data-unit-key={unit.key} className={cls} />
      })}
    </g>
  )
})

interface InsetGroupProps {
  inset: InsetModel
  visitedIds: ReadonlySet<string>
  hoveredKey: string | null
}

function InsetGroup({ inset, visitedIds, hoveredKey }: InsetGroupProps) {
  const clipId = useId()
  const { x, y, width, height, label, units, bordersD, decorationD } = inset
  const hovered = hoveredKey ? units.find((u) => u.key === hoveredKey) : undefined

  return (
    <g className="atlas-inset" transform={`translate(${x}, ${y})`}>
      <defs>
        <clipPath id={clipId}>
          <rect width={width} height={height} rx={6} />
        </clipPath>
      </defs>
      <rect className="atlas-inset__frame" width={width} height={height} rx={6} />
      <g clipPath={`url(#${clipId})`}>
        <g>
          {units.map((unit) => (
            <path
              key={`hit-${unit.key}`}
              className="atlas-inset__hit"
              d={unit.d}
              data-unit-key={unit.key}
            />
          ))}
        </g>
        <g className="atlas-units">
          {units.map((unit) => (
            <path
              key={unit.key}
              d={unit.d}
              data-unit-key={unit.key}
              className={visitedIds.has(unit.key) ? 'atlas-unit is-visited' : 'atlas-unit'}
            />
          ))}
        </g>
        <path className="atlas-inset__borders" d={bordersD} />
        {decorationD && <path className="atlas-decoration" d={decorationD} />}
        {hovered && <path className="atlas-hover-outline" d={hovered.d} />}
      </g>
      <text className="atlas-inset__label" x={8} y={height - 8}>
        {label}
      </text>
    </g>
  )
}

export function Atlas2DMap({ scope, dataset, focusedRegionKey, onClose }: Atlas2DMapProps) {
  const [loaded, setLoaded] = useState<LoadedState | null>(null)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [tooltipPos, setTooltipPos] = useState<TooltipPos | null>(null)
  const [saving, setSaving] = useState(false)

  const containerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const viewportRef = useRef<SVGGElement>(null)
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null)

  useEffect(() => {
    let cancelled = false
    loadAtlas2D(scope)
      .then((model) => {
        if (!cancelled) setLoaded({ scope, model, error: null })
      })
      .catch((err) => {
        if (!cancelled) {
          setLoaded({
            scope,
            model: null,
            error: err instanceof Error ? err.message : 'Failed to load map data',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [scope])

  const activeModel = loaded?.scope === scope ? loaded.model : null
  const activeError = loaded?.scope === scope ? loaded.error : null
  const loading = !activeModel && !activeError

  const visitedIds = useMemo<ReadonlySet<string>>(() => {
    if (scope === 'world') return new Set(dataset.visited.countries)
    if (scope === 'china') return new Set(dataset.visited.units.china)
    return new Set(dataset.visited.units.japan)
  }, [dataset.visited, scope])

  const countryMetaById = useMemo(
    () => new Map(dataset.visited.countriesMeta.map((c) => [c.key, c])),
    [dataset.visited.countriesMeta],
  )

  const focusedProvinceRaw =
    scope === 'china' && focusedRegionKey?.startsWith('CN-')
      ? focusedRegionKey.slice(3)
      : null
  const focusedUnitKey =
    scope === 'japan' && focusedRegionKey?.startsWith('JP-') ? focusedRegionKey : null

  const padX = scope === 'world' ? 36 : 56
  const padTop = scope === 'world' ? 68 : 60
  const padBottom = scope === 'world' ? 56 : 104
  const viewBoxW = activeModel ? activeModel.width + padX * 2 : 1000
  const viewBoxH = activeModel ? activeModel.height + padTop + padBottom : 640

  const meta = SCOPE_META[scope]

  useEffect(() => {
    const svg = svgRef.current
    const group = viewportRef.current
    if (!svg || !group || !activeModel) return

    group.removeAttribute('transform')
    svg.classList.remove('atlas-2d__svg--zoomed')

    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, meta.maxScale])
      .translateExtent([
        [-padX - 80, -padTop - 80],
        [activeModel.width + padX + 80, activeModel.height + padBottom + 80],
      ])
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        group.setAttribute('transform', event.transform.toString())
        svg.classList.toggle('atlas-2d__svg--zoomed', event.transform.k > 1.02)
      })

    const selection = select(svg)
    selection.call(behavior).call(behavior.transform, zoomIdentity).on('dblclick.zoom', null)
    zoomBehaviorRef.current = behavior

    return () => {
      selection.on('.zoom', null)
      zoomBehaviorRef.current = null
    }
  }, [activeModel, meta.maxScale, padBottom, padTop, padX])

  const handleReset = useCallback(() => {
    const svg = svgRef.current
    const behavior = zoomBehaviorRef.current
    if (!svg || !behavior) return
    select(svg).call(behavior.transform, zoomIdentity)
  }, [])

  const handleZoomBy = useCallback((factor: number) => {
    const svg = svgRef.current
    const behavior = zoomBehaviorRef.current
    if (!svg || !behavior) return
    select(svg).call(behavior.scaleBy, factor)
  }, [])

  const handlePointerMove = useCallback((e: React.PointerEvent<SVGSVGElement>) => {
    const key = unitKeyOf(e.target)
    setHoveredKey(key)
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect || !key) {
      setTooltipPos(null)
      return
    }
    setTooltipPos({ x: e.clientX - rect.left, y: e.clientY - rect.top })
  }, [])

  const handlePointerLeave = useCallback(() => {
    setHoveredKey(null)
    setTooltipPos(null)
  }, [])

  const hoveredUnit = activeModel && hoveredKey ? (activeModel.byKey.get(hoveredKey) ?? null) : null
  const hoveredVisited = hoveredUnit ? visitedIds.has(hoveredUnit.key) : false

  const hoveredMetaText = useMemo(() => {
    if (!hoveredUnit) return ''
    if (scope === 'china') {
      const count = dataset.visited.poiCountByUnit.china[hoveredUnit.key] || 0
      const parts: string[] = []
      if (hoveredUnit.subtitle) parts.push(hoveredUnit.subtitle)
      if (hoveredVisited) {
        parts.push(
          count > 0 ? `Visited · ${count} ${plural(count, 'place', 'places')}` : 'Visited',
        )
      } else {
        parts.push('Unvisited')
      }
      return parts.join(' · ')
    }
    if (scope === 'japan') {
      const count = dataset.visited.poiCountByUnit.japan[hoveredUnit.key] || 0
      const parts: string[] = []
      if (hoveredUnit.subtitle) parts.push(hoveredUnit.subtitle)
      if (hoveredVisited) {
        parts.push(
          count > 0 ? `Visited · ${count} ${plural(count, 'place', 'places')}` : 'Visited',
        )
      } else {
        parts.push('Unvisited')
      }
      return parts.join(' · ')
    }
    const cMeta = countryMetaById.get(hoveredUnit.key)
    if (hoveredVisited) {
      const parts = ['Visited']
      if (cMeta?.cityCount) {
        parts.push(`${cMeta.cityCount} ${plural(cMeta.cityCount, 'city', 'cities')}`)
      }
      if (cMeta?.poiCount) {
        parts.push(`${cMeta.poiCount} ${plural(cMeta.poiCount, 'place', 'places')}`)
      }
      return parts.join(' · ')
    }
    return 'Unvisited'
  }, [countryMetaById, dataset.visited.poiCountByUnit, hoveredUnit, hoveredVisited, scope])

  const legendSummary = useMemo(() => {
    if (scope === 'world') {
      return `${dataset.stats.countries} ${plural(dataset.stats.countries, 'country', 'countries')} · ${dataset.stats.cities} ${plural(dataset.stats.cities, 'city', 'cities')}`
    }
    if (scope === 'china') {
      const unitCount = dataset.visited.units.china.length
      return `${dataset.stats.chinaProvinces}/${ADMIN_CATALOG.china.length} provinces · ${unitCount} ${plural(unitCount, 'city', 'cities')}`
    }
    return `${dataset.stats.japanPrefectures}/${ADMIN_CATALOG.japan.length} prefectures`
  }, [dataset.stats, dataset.visited.units.china.length, scope])

  const handleSavePng = useCallback(async () => {
    const svg = svgRef.current
    if (!svg || saving) return
    setSaving(true)
    try {
      await saveAtlas2DPng({
        svg,
        fileSlug: scope,
        title: meta.title,
        subtitle: legendSummary,
      })
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }, [legendSummary, meta.title, saving, scope])

  return (
    <div ref={containerRef} className="atlas-2d">
      <header className="atlas-topbar">
        <button
          type="button"
          className="atlas-topbar__back"
          onClick={onClose}
          aria-label="Back to 3D Globe"
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M10 3.5 5.5 8 10 12.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Back</span>
        </button>

        <div className="atlas-topbar__meta">
          <span className="atlas-topbar__kicker">{meta.kicker}</span>
          <span className="atlas-topbar__dot" aria-hidden="true">
            ·
          </span>
          <span className="atlas-topbar__summary">{legendSummary}</span>
        </div>
      </header>

      {loading && <div className="atlas-2d__state">Loading vector map...</div>}
      {activeError && <div className="atlas-2d__state is-error">{activeError}</div>}

      {activeModel && (
        <svg
          ref={svgRef}
          className="atlas-2d__svg"
          viewBox={`${-padX} ${-padTop} ${viewBoxW} ${viewBoxH}`}
          role="img"
          aria-label={meta.title}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <g ref={viewportRef} className="atlas-2d__viewport">
            <UnitPaths
              units={activeModel.units}
              visitedIds={visitedIds}
              focusedProvinceRaw={focusedProvinceRaw}
              focusedUnitKey={focusedUnitKey}
            />
            {activeModel.borders.map((layer) => (
              <path
                key={layer.kind}
                className={`atlas-borders atlas-borders--${layer.kind}`}
                d={layer.d}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {activeModel.decorations?.map((layer, index) => (
              <path
                key={index}
                className="atlas-decoration"
                d={layer.d}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {hoveredUnit && (
              <path
                className="atlas-hover-outline"
                d={hoveredUnit.d}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
          {activeModel.inset && (
            <InsetGroup
              inset={activeModel.inset}
              visitedIds={visitedIds}
              hoveredKey={hoveredKey}
            />
          )}
        </svg>
      )}

      {hoveredUnit && tooltipPos && (
        <div
          className="atlas-tooltip"
          style={{ transform: `translate(${tooltipPos.x + 14}px, ${tooltipPos.y - 12}px)` }}
          role="status"
        >
          <span
            className={`atlas-tooltip__dot ${hoveredVisited ? 'is-visited' : ''}`}
            aria-hidden="true"
          />
          <div className="atlas-tooltip__body">
            <div className="atlas-tooltip__name">{hoveredUnit.name}</div>
            {hoveredMetaText && <div className="atlas-tooltip__meta">{hoveredMetaText}</div>}
          </div>
        </div>
      )}

      <div className="atlas-dock" aria-label="2D map export and zoom controls">
        <button
          type="button"
          className="atlas-export-btn"
          onClick={handleSavePng}
          disabled={!activeModel || saving}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 2.5v7.5m0 0L5.2 7.2M8 10l2.8-2.8M3 11.5v1.2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1.2"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{saving ? 'Exporting...' : 'Save PNG'}</span>
        </button>

        <div className="star-controls" role="group" aria-label="2D map zoom controls">
          <button
            type="button"
            className="star-controls__btn star-controls__btn--reset"
            onClick={handleReset}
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
            onClick={() => handleZoomBy(1.45)}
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
            onClick={() => handleZoomBy(1 / 1.45)}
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
    </div>
  )
}

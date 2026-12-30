import { useMemo, useState } from 'react'
import type { Atlas2DScope } from '../data/atlas2d'
import { ADMIN_CATALOG } from '../data/footprints'
import type {
  AdminRegionItem,
  CountryVisitedMeta,
  FootprintCity,
  FootprintDataset,
} from '../data/footprints'
import { CircularFlag } from './CircularFlag'
import './footprintSidebar.css'

type CollectionPoolId = 'china' | 'japan'
type CityViewMode = 'rank' | 'country'

const TOP_CITIES_COUNT = 8

function plural(count: number, singular: string, pluralForm: string): string {
  return count === 1 ? singular : pluralForm
}

interface FootprintSidebarProps {
  dataset: FootprintDataset
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  activeAtlasScope: Atlas2DScope | null
  activeCityId: string | null
  activeRegionKey: string | null
  onOpenExport: () => void
  onOpenAtlas: (scope: Atlas2DScope) => void
  onSelectCity: (city: FootprintCity) => void
  onSelectRegion: (region: AdminRegionItem) => void
  onSelectCountry: (country: CountryVisitedMeta) => void
  onHoverRegion: (regionKey: string | null) => void
  onResetOverview: () => void
}

interface CollectionConfig {
  id: CollectionPoolId
  alpha2: string
  label: string
  unitLabel: string
  items: readonly AdminRegionItem[]
  visitedRawKeys: readonly string[]
  poiCounts: Readonly<Record<string, number>>
  barClass: string
}

export function FootprintSidebar({
  dataset,
  collapsed,
  onCollapsedChange,
  activeAtlasScope,
  activeCityId,
  activeRegionKey,
  onOpenExport,
  onOpenAtlas,
  onSelectCity,
  onSelectRegion,
  onSelectCountry,
  onHoverRegion,
  onResetOverview,
}: FootprintSidebarProps) {
  const [expandedPool, setExpandedPool] = useState<CollectionPoolId | null>(null)
  const [cityViewMode, setCityViewMode] = useState<CityViewMode>('rank')
  const [showAllCities, setShowAllCities] = useState(false)
  const [expandedCountries, setExpandedCountries] = useState<ReadonlySet<string>>(
    () => new Set(['中国', '日本']),
  )
  const [showPending, setShowPending] = useState(false)

  const collections = useMemo<readonly CollectionConfig[]>(
    () => [
      {
        id: 'china',
        alpha2: 'CN',
        label: '中国',
        unitLabel: 'Provinces',
        items: ADMIN_CATALOG.china,
        visitedRawKeys: dataset.visited.provinces.china,
        poiCounts: dataset.visited.poiCountByProvince.china,
        barClass: 'is-cn',
      },
      {
        id: 'japan',
        alpha2: 'JP',
        label: '日本',
        unitLabel: 'Prefectures',
        items: ADMIN_CATALOG.japan,
        visitedRawKeys: dataset.visited.provinces.japan,
        poiCounts: dataset.visited.poiCountByProvince.japan,
        barClass: 'is-jp',
      },
    ],
    [dataset.visited.poiCountByProvince, dataset.visited.provinces],
  )

  const sortedCities = useMemo(
    () =>
      [...dataset.cities].sort(
        (a, b) =>
          b.poisLocated - a.poisLocated ||
          b.poisTotal - a.poisTotal ||
          a.name.localeCompare(b.name, 'zh-Hans-CN'),
      ),
    [dataset.cities],
  )

  const visibleRankedCities = useMemo(
    () => (showAllCities ? sortedCities : sortedCities.slice(0, TOP_CITIES_COUNT)),
    [showAllCities, sortedCities],
  )

  const citiesByCountry = useMemo(() => {
    const groups = new Map<
      string,
      { country: string; alpha2: string; totalPois: number; cities: FootprintCity[] }
    >()
    for (const city of sortedCities) {
      const key = city.country || 'Other'
      const entry = groups.get(key) ?? {
        country: key,
        alpha2: city.countryAlpha2 || 'CN',
        totalPois: 0,
        cities: [],
      }
      entry.totalPois += city.poisLocated
      entry.cities.push(city)
      groups.set(key, entry)
    }
    return [...groups.values()].sort(
      (a, b) =>
        b.totalPois - a.totalPois ||
        b.cities.length - a.cities.length ||
        a.country.localeCompare(b.country, 'zh-Hans-CN'),
    )
  }, [sortedCities])

  const toggleCountryGroup = (country: string) => {
    setExpandedCountries((prev) => {
      const next = new Set(prev)
      if (next.has(country)) next.delete(country)
      else next.add(country)
      return next
    })
  }

  const renderCityButton = (city: FootprintCity, rankIndex: number | null, showCountryTag: boolean) => {
    const isActive = activeCityId === city.id
    const rankLabel = rankIndex !== null ? String(rankIndex + 1).padStart(2, '0') : null
    return (
      <button
        key={city.id}
        type="button"
        className={`city-row ${isActive ? 'is-active' : ''}`}
        aria-pressed={isActive}
        onClick={() => onSelectCity(city)}
      >
        <div className="city-row__left">
          {rankLabel && <span className="city-row__rank">{rankLabel}</span>}
          {showCountryTag && (
            <CircularFlag
              countryCode={city.countryAlpha2 || 'CN'}
              size={16}
              title={city.country}
            />
          )}
          <span className="city-row__name">{city.name}</span>
          {showCountryTag && <span className="city-row__country">{city.country}</span>}
        </div>
        <span className="city-row__count">
          {city.poisLocated > 0 ? city.poisLocated : '·'}
        </span>
      </button>
    )
  }

  return (
    <>
      {collapsed && (
        <button
          type="button"
          className="sidebar-reopen-btn"
          onClick={() => onCollapsedChange(false)}
          aria-label="Expand sidebar"
          title="Expand sidebar ([)"
        >
          <span className="sidebar-reopen-btn__dot" aria-hidden="true" />
          <span className="sidebar-reopen-btn__text">
            <strong>{dataset.stats.countries}</strong>{' '}
            {plural(dataset.stats.countries, 'country', 'countries')} ·{' '}
            <strong>{dataset.stats.cities}</strong>{' '}
            {plural(dataset.stats.cities, 'city', 'cities')} ·{' '}
            <strong>{dataset.stats.poisLocated}</strong>{' '}
            {plural(dataset.stats.poisLocated, 'place', 'places')}
          </span>
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M6 3.5 10.5 8 6 12.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      )}

      <aside
        className={`fp-sidebar ${collapsed ? 'is-collapsed' : ''}`}
        aria-label="Footprint Passport & Statistics"
        aria-hidden={collapsed}
      >
        <div className="fp-sidebar__scroll">
          {/* ==================== 1. SPATIAL OBSIDIAN PASSPORT HEADER ==================== */}
          <section className="passport-hero">
            <span aria-hidden="true" className="passport-hero__glow" />

            <div className="passport-card__inner">
              <div className="passport-card__header">
                <button
                  type="button"
                  className="passport-card__brand"
                  onClick={onResetOverview}
                  title="Reset globe view"
                >
                  <h1 className="passport-card__title">MY FOOTPRINT PASSPORT</h1>
                  <div className="passport-card__sub">
                    <svg width="13" height="9" viewBox="0 0 16 11" fill="none" aria-hidden="true">
                      <rect
                        x="0.75"
                        y="0.75"
                        width="14.5"
                        height="9.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <line
                        x1="0.75"
                        y1="5.5"
                        x2="5.2"
                        y2="5.5"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <line
                        x1="10.8"
                        y1="5.5"
                        x2="15.25"
                        y2="5.5"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <circle cx="8" cy="5.5" r="2.2" stroke="currentColor" strokeWidth="1.2" />
                    </svg>
                    <span>PASSPORT · PLACES · ATLAS</span>
                  </div>
                </button>

                <div className="passport-card__tools">
                  <button
                    type="button"
                    className="passport-icon-btn"
                    onClick={onOpenExport}
                    title="Export Passport PNG"
                    aria-label="Export Passport PNG"
                  >
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                      <path
                        d="M8 2.5v7.5m0-7.5L5.2 5.3M8 2.5l2.8 2.8M3 10.5v2a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-2"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="passport-icon-btn"
                    onClick={() => onCollapsedChange(true)}
                    title="Pure globe view ([)"
                    aria-label="Collapse sidebar"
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
                  </button>
                </div>
              </div>

              {/* Core Telemetry: PLACES | CITIES | COUNTRIES */}
              <div className="passport-metrics-primary">
                <div>
                  <div className="passport-metric__label">PLACES</div>
                  <div className="passport-metric__big">
                    {dataset.stats.poisLocated.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="passport-metric__label">CITIES</div>
                  <div className="passport-metric__big">{dataset.stats.cities}</div>
                </div>
                <div>
                  <div className="passport-metric__label">COUNTRIES</div>
                  <div className="passport-metric__big">{dataset.stats.countries}</div>
                </div>
              </div>

              {/* Bottom Flag Strip + 2D World Atlas Trigger */}
              <div className="passport-flags-row">
                <div className="passport-flags-stack">
                  {dataset.visited.countriesMeta.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      className="passport-flag-btn"
                      onClick={() => onSelectCountry(c)}
                      title={`${c.name} · ${c.cityCount} ${plural(c.cityCount, 'city', 'cities')}${c.poiCount > 0 ? ` · ${c.poiCount} ${plural(c.poiCount, 'place', 'places')}` : ''}`}
                    >
                      <CircularFlag countryCode={c.alpha2} size={24} title={c.name} />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className={`passport-map-btn ${activeAtlasScope === 'world' ? 'is-active' : ''}`}
                  aria-label="World 2D map"
                  aria-pressed={activeAtlasScope === 'world'}
                  title="World 2D Atlas"
                  onClick={() => onOpenAtlas('world')}
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M2.2 4.1 5.9 2.7l4.2 1.5 3.7-1.4v9.1l-3.7 1.4-4.2-1.5-3.7 1.4V4.1Z"
                      stroke="currentColor"
                      strokeWidth="1.25"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M5.9 2.7v9.1m4.2-7.6v9.1"
                      stroke="currentColor"
                      strokeWidth="1.15"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </section>

          {/* ==================== 2. COLLECTIONS（中 / 日 一级行政区收集进度） ==================== */}
          <section className="fp-section" aria-label="Regional collections">
            <div className="fp-section__head">
              <span className="fp-section__label">COLLECTIONS</span>
            </div>

            <div className="fp-surface-group">
              {collections.map((pool) => {
                const visitedSet = new Set(pool.visitedRawKeys)
                const total = pool.items.length
                const count = visitedSet.size
                const pct = total > 0 ? Math.round((count / total) * 100) : 0
                const isExpanded = expandedPool === pool.id

                const sortedItems = isExpanded
                  ? [...pool.items].sort((a, b) => {
                      const aHit = visitedSet.has(a.rawKey) ? 1 : 0
                      const bHit = visitedSet.has(b.rawKey) ? 1 : 0
                      if (aHit !== bHit) return bHit - aHit
                      const aCount = pool.poiCounts[a.rawKey] || 0
                      const bCount = pool.poiCounts[b.rawKey] || 0
                      if (aCount !== bCount) return bCount - aCount
                      return a.shortName.localeCompare(b.shortName, 'zh-Hans-CN')
                    })
                  : []

                const isAtlasActive = activeAtlasScope === pool.id

                return (
                  <div key={pool.id} className="collection-row">
                    <div className="collection-row__bar">
                      <button
                        type="button"
                        className="collection-row__trigger"
                        aria-expanded={isExpanded}
                        onClick={() => setExpandedPool(isExpanded ? null : pool.id)}
                      >
                        <div className="collection-row__top">
                          <div className="collection-row__left">
                            <CircularFlag countryCode={pool.alpha2} size={17} title={pool.label} />
                            <span className="collection-row__name">{pool.label}</span>
                            <span className="collection-row__unit">{pool.unitLabel}</span>
                          </div>
                          <div className="collection-row__right">
                            <span className="collection-row__fraction">
                              <strong>{count}</strong> / {total}
                            </span>
                            <span className="collection-row__pct">{pct}%</span>
                            <svg
                              className={`collection-row__chev ${isExpanded ? 'is-open' : ''}`}
                              width="11"
                              height="11"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M3 4.5 6 7.5 9 4.5"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </div>
                        </div>
                        <div className="fp-bar-track">
                          <div
                            className={`fp-bar-fill ${pool.barClass}`}
                            style={{ width: `${count > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </button>

                      <button
                        type="button"
                        className={`collection-row__map-btn ${isAtlasActive ? 'is-active' : ''}`}
                        onClick={() => onOpenAtlas(pool.id)}
                        aria-label={`${pool.label} 2D map`}
                        aria-pressed={isAtlasActive}
                        title={`${pool.label} 2D Atlas`}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 16 16"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M2.2 4.1 5.9 2.7l4.2 1.5 3.7-1.4v9.1l-3.7 1.4-4.2-1.5-3.7 1.4V4.1Z"
                            stroke="currentColor"
                            strokeWidth="1.25"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M5.9 2.7v9.1m4.2-7.6v9.1"
                            stroke="currentColor"
                            strokeWidth="1.15"
                          />
                        </svg>
                      </button>
                    </div>

                    {isExpanded && (
                      <div
                        className="collection-grid"
                        onMouseLeave={() => onHoverRegion(null)}
                      >
                        {sortedItems.map((item) => {
                          const isVisited = visitedSet.has(item.rawKey)
                          const isActive = activeRegionKey === item.key
                          return (
                            <button
                              key={item.key}
                              type="button"
                              aria-pressed={isActive}
                              className={`region-chip ${isVisited ? 'is-visited' : ''} ${
                                isActive ? 'is-active' : ''
                              }`}
                              onMouseEnter={() => onHoverRegion(item.key)}
                              onFocus={() => onHoverRegion(item.key)}
                              onBlur={() => onHoverRegion(null)}
                              onClick={() => onSelectRegion(item)}
                            >
                              <span>{item.shortName}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {/* ==================== 3. CITIES（纯排版层次，无冗余进度条） ==================== */}
          <section className="fp-section fp-section--grow" aria-label="Cities">
            <div className="fp-section__head">
              <span className="fp-section__label">CITIES · {dataset.stats.cities}</span>
              <div className="fp-mini-switch" role="tablist" aria-label="Sort cities">
                <button
                  type="button"
                  role="tab"
                  aria-selected={cityViewMode === 'rank'}
                  className={`fp-mini-switch__btn ${cityViewMode === 'rank' ? 'is-active' : ''}`}
                  onClick={() => setCityViewMode('rank')}
                >
                  TOP
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={cityViewMode === 'country'}
                  className={`fp-mini-switch__btn ${cityViewMode === 'country' ? 'is-active' : ''}`}
                  onClick={() => setCityViewMode('country')}
                >
                  COUNTRY
                </button>
              </div>
            </div>

            {cityViewMode === 'rank' ? (
              <div className="city-list">
                {visibleRankedCities.map((city, idx) => renderCityButton(city, idx, true))}
                {sortedCities.length > TOP_CITIES_COUNT && (
                  <button
                    type="button"
                    className="fp-list-more"
                    onClick={() => setShowAllCities((v) => !v)}
                  >
                    {showAllCities
                      ? 'Show Top 8'
                      : `Show all ${sortedCities.length} cities`}
                  </button>
                )}
              </div>
            ) : (
              <div className="country-list">
                {citiesByCountry.map((group) => {
                  const isOpen = expandedCountries.has(group.country)
                  return (
                    <div key={group.country} className="country-group">
                      <button
                        type="button"
                        className="country-group__head"
                        aria-expanded={isOpen}
                        onClick={() => toggleCountryGroup(group.country)}
                      >
                        <div className="country-group__left">
                          <CircularFlag
                            countryCode={group.alpha2}
                            size={16}
                            title={group.country}
                          />
                          <span className="country-group__name">{group.country}</span>
                          <span className="country-group__count">
                            {group.cities.length} {plural(group.cities.length, 'city', 'cities')}
                          </span>
                        </div>
                        <div className="country-group__right">
                          {group.totalPois > 0 && (
                            <span className="country-group__pois">{group.totalPois}</span>
                          )}
                          <svg
                            className={`collection-row__chev ${isOpen ? 'is-open' : ''}`}
                            width="11"
                            height="11"
                            viewBox="0 0 12 12"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M3 4.5 6 7.5 9 4.5"
                              stroke="currentColor"
                              strokeWidth="1.4"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      </button>
                      {isOpen && (
                        <div className="country-group__body">
                          {group.cities.map((city) => renderCityButton(city, null, false))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* ==================== 4. PENDING（待补坐标快捷折叠） ==================== */}
          {dataset.unlocated.length > 0 && (
            <section className="fp-pending">
              <button
                type="button"
                className="fp-pending__toggle"
                aria-expanded={showPending}
                onClick={() => setShowPending((v) => !v)}
              >
                <span className="fp-pending__label">PENDING · {dataset.unlocated.length}</span>
                <span>{showPending ? 'Hide' : 'Show'}</span>
              </button>
              {showPending && (
                <div className="fp-pending__list">
                  {dataset.unlocated.map((item) => (
                    <a
                      key={item.id}
                      href={item.notionUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="fp-pending__item"
                    >
                      <span className="fp-pending__name">{item.name}</span>
                      <span className="fp-pending__meta">{item.cityName || item.country} ↗</span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </aside>
    </>
  )
}

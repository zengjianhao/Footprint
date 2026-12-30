import worldUrl from 'world-atlas/countries-50m.json?url'
import { buildChina } from '../geo/china'
import { buildJapan } from '../geo/japan'
import type { ChinaModel, ChinaTopology, JapanModel, JapanTopology, WorldModel, WorldTopology } from '../geo/types'
import { buildWorld } from '../geo/world'
import chinaUrl from './china/china-cities.json?url'
import { fetchJson } from './fetchJson'
import japanUrl from './japan/japan-prefectures.json?url'
import { cachedLoader } from './useAsync'

export type Atlas2DScope = 'world' | 'china' | 'japan'

export const loadWorld2D = cachedLoader<WorldModel>(async () =>
  buildWorld(await fetchJson<WorldTopology>(worldUrl, 'world map data')),
)

export const loadChina2D = cachedLoader<ChinaModel>(async () =>
  buildChina(await fetchJson<ChinaTopology>(chinaUrl, 'China map data')),
)

export const loadJapan2D = cachedLoader<JapanModel>(async () =>
  buildJapan(await fetchJson<JapanTopology>(japanUrl, 'Japan map data')),
)

export function loadAtlas2D(scope: Atlas2DScope): Promise<WorldModel | ChinaModel | JapanModel> {
  switch (scope) {
    case 'world':
      return loadWorld2D()
    case 'china':
      return loadChina2D()
    case 'japan':
      return loadJapan2D()
  }
}
